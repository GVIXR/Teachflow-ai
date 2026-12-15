import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";
import { Page } from "../../components/layout/Page";
import { Button } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { ErrorState } from "../../components/ui/ErrorState";
import { LoadingState } from "../../components/ui/LoadingState";
import { useMessages } from "../../i18n";
import type { AppError } from "../../domain/core/errors";
import type { FieldError } from "../../domain/core/validation";
import {
  educationLevels,
  gradeRanges,
  outputLanguages,
  type EducationLevel,
} from "../../domain/education";
import {
  requiresCredential,
  summarizeProvider,
  type ProviderConfig,
} from "../../domain/providers";
import { createQuizResource } from "../../domain/resources";
import {
  difficulties,
  questionTypes,
  type Difficulty,
  type QuestionType,
} from "../../domain/quiz/input";
import type { Quiz, QuizQuestion } from "../../domain/quiz/output";
import { quizWorkflow } from "../../domain/quiz/definition";
import { createQuizExecutor } from "./quizExecutor";
import { createWorkflowSession } from "../../domain/workflow/session";
import { loadPreferences } from "../../lib/storage";
import { saveResource } from "../../lib/storage";
import { getProvider } from "../../lib/providers";
import styles from "./QuizGeneratorPage.module.css";

type PagePhase = "loading" | "ready" | "no-provider" | "no-credential" | "error";

export function QuizGeneratorPage() {
  const m = useMessages();
  const page = m.pages.quizGenerator;
  const labels = m.labels;

  const [phase, setPhase] = useState<PagePhase>("loading");
  const [loadError, setLoadError] = useState<AppError | null>(null);
  const [activeProvider, setActiveProvider] = useState<ProviderConfig | null>(
    null,
  );
  const [defaults, setDefaults] = useState<{
    educationLevel: EducationLevel | null;
    outputLanguage: string;
  }>({ educationLevel: null, outputLanguage: "en" });

  const [loadTrigger, setLoadTrigger] = useState(0);

  const reload = useCallback(() => {
    setPhase("loading");
    setLoadTrigger((n) => n + 1);
  }, []);

  useEffect(() => {
    let active = true;

    loadPreferences().then(async (prefsResult) => {
      if (!active) return;
      if (!prefsResult.ok) {
        setLoadError(prefsResult.error);
        setPhase("error");
        return;
      }
      const prefs = prefsResult.value;
      setDefaults({
        educationLevel: prefs.defaultEducationLevel,
        outputLanguage: prefs.defaultOutputLanguage,
      });
      if (!prefs.activeProviderId) {
        setPhase("no-provider");
        return;
      }
      const provResult = await getProvider(prefs.activeProviderId);
      if (!active) return;
      if (!provResult.ok) {
        setLoadError(provResult.error);
        setPhase("error");
        return;
      }
      if (!provResult.value) {
        setPhase("no-provider");
        return;
      }
      const provider = provResult.value;
      if (requiresCredential(provider) && provider.credential !== "stored") {
        setActiveProvider(provider);
        setPhase("no-credential");
        return;
      }
      setActiveProvider(provider);
      setPhase("ready");
    });

    return () => {
      active = false;
    };
  }, [loadTrigger]);

  if (phase === "loading") {
    return (
      <Page title={page.title} description={page.description}>
        <LoadingState />
      </Page>
    );
  }

  if (phase === "error") {
    return (
      <Page title={page.title} description={page.description}>
        <ErrorState
          title={page.providerError}
          details={loadError?.message}
          detailsLabel={m.states.errorDetails}
          action={<Button onClick={reload}>{m.states.reload}</Button>}
        />
      </Page>
    );
  }

  if (phase === "no-provider") {
    return (
      <Page title={page.title} description={page.description}>
        <EmptyState title={page.noProvider} body={page.noProviderHint} />
      </Page>
    );
  }

  if (phase === "no-credential") {
    return (
      <Page title={page.title} description={page.description}>
        <EmptyState title={page.noCredential} body={page.noCredentialHint} />
      </Page>
    );
  }

  return (
    <Page title={page.title} description={page.description}>
      <QuizWorkflow
        provider={activeProvider!}
        defaults={defaults}
        labels={labels}
        page={page}
        onReset={reload}
      />
    </Page>
  );
}

function QuizWorkflow({
  provider,
  defaults,
  labels,
  page,
  onReset,
}: {
  provider: ProviderConfig;
  defaults: { educationLevel: EducationLevel | null; outputLanguage: string };
  labels: ReturnType<typeof useMessages>["labels"];
  page: ReturnType<typeof useMessages>["pages"]["quizGenerator"];
  onReset: () => void;
}) {
  const m = useMessages();
  const [saveError, setSaveError] = useState(false);
  const pendingResourceRef = useRef<ReturnType<typeof createQuizResource> | null>(null);

  const session = useMemo(
    () =>
      createWorkflowSession(
        quizWorkflow,
        createQuizExecutor(provider.id),
        { executionId: crypto.randomUUID() },
      ),
    [provider.id],
  );

  const state = useSyncExternalStore(session.subscribe, session.getState);

  const handleSubmit = useCallback(
    (raw: Record<string, unknown>) => {
      session.submit(raw);
    },
    [session],
  );

  const handleAccept = useCallback(async () => {
    if (state.status !== "review") return;
    const result = session.accept();
    if (!result.ok) return;
    const resource = createQuizResource({
      id: crypto.randomUUID(),
      now: new Date().toISOString(),
      input: state.input,
      quiz: state.output,
      origin: {
        workflowId: quizWorkflow.id,
        workflowVersion: quizWorkflow.version,
        executionId: session.executionId,
        provider: summarizeProvider(provider),
      },
    });
    pendingResourceRef.current = resource;
    const saved = await saveResource(resource);
    if (!saved.ok) {
      setSaveError(true);
    } else {
      pendingResourceRef.current = null;
    }
  }, [state, session, provider]);

  const handleRetrySave = useCallback(async () => {
    const resource = pendingResourceRef.current;
    if (!resource) return;
    setSaveError(false);
    const saved = await saveResource(resource);
    if (!saved.ok) {
      setSaveError(true);
    } else {
      pendingResourceRef.current = null;
    }
  }, []);

  if (state.status === "draft") {
    return (
      <QuizForm
        defaults={defaults}
        labels={labels}
        page={page}
        fieldErrors={state.fieldErrors}
        draft={state.draft}
        onSubmit={handleSubmit}
      />
    );
  }

  if (state.status === "running") {
    return (
      <div className={styles.runningState}>
        <p>{page.generating}</p>
        <Button onClick={() => session.cancel()}>{page.cancel}</Button>
      </div>
    );
  }

  if (state.status === "review") {
    return (
      <QuizReview
        quiz={state.output}
        labels={labels}
        page={page}
        onRegenerate={() => session.regenerate()}
        onAccept={handleAccept}
      />
    );
  }

  if (state.status === "accepted") {
    return (
      <div className={styles.successBanner}>
        <h2>{page.acceptedTitle}</h2>
        <p>{page.acceptedBody}</p>
        {saveError && (
          <>
            <p className={styles.errorMessage}>{page.saveError}</p>
            <Button onClick={handleRetrySave}>{page.retrySave}</Button>
          </>
        )}
        <div className={styles.successActions}>
          <Button onClick={onReset}>{page.generateAnother}</Button>
        </div>
      </div>
    );
  }

  if (state.status === "failed") {
    const errorMsg =
      state.error.code === "invalid_output"
        ? page.invalidOutput
        : state.error.code === "unsupported_protocol"
          ? page.unsupportedProtocol
          : page.providerError;
    return (
      <>
        <ErrorState
          title={errorMsg}
          details={state.error.message}
          detailsLabel={m.states.errorDetails}
        />
        <p className={styles.hint}>{page.retryHint}</p>
        <div className={styles.actions}>
          <Button onClick={() => session.regenerate()}>
            {page.regenerate}
          </Button>
          <Button onClick={() => session.edit()}>{page.editQuestion}</Button>
        </div>
      </>
    );
  }

  if (state.status === "cancelled") {
    return (
      <div className={styles.actions}>
        <Button onClick={() => session.regenerate()}>
          {page.regenerate}
        </Button>
        <Button onClick={() => session.edit()}>{page.editQuestion}</Button>
      </div>
    );
  }

  return null;
}

function QuizForm({
  defaults,
  labels,
  page,
  fieldErrors,
  draft,
  onSubmit,
}: {
  defaults: { educationLevel: EducationLevel | null; outputLanguage: string };
  labels: ReturnType<typeof useMessages>["labels"];
  page: ReturnType<typeof useMessages>["pages"]["quizGenerator"];
  fieldErrors: FieldError[];
  draft: unknown;
  onSubmit: (raw: Record<string, unknown>) => void;
}) {
  const draftRecord =
    typeof draft === "object" && draft !== null
      ? (draft as Record<string, unknown>)
      : {};

  const initLevel = (): EducationLevel => {
    const val = draftRecord.educationLevel;
    if (
      typeof val === "string" &&
      (educationLevels as readonly string[]).includes(val)
    ) {
      return val as EducationLevel;
    }
    return defaults.educationLevel ?? "primary";
  };

  const [subject, setSubject] = useState(
    typeof draftRecord.subject === "string" ? draftRecord.subject : "",
  );
  const [topic, setTopic] = useState(
    typeof draftRecord.topic === "string" ? draftRecord.topic : "",
  );
  const [educationLevel, setEducationLevel] = useState<EducationLevel>(
    initLevel,
  );
  const [grade, setGrade] = useState(() => {
    const val = draftRecord.grade;
    if (typeof val === "number") return val;
    return gradeRanges[initLevel()].min;
  });
  const [questionCount, setQuestionCount] = useState(() => {
    const val = draftRecord.questionCount;
    return typeof val === "number" ? val : 5;
  });
  const [selectedTypes, setSelectedTypes] = useState<QuestionType[]>(() => {
    const val = draftRecord.questionTypes;
    if (Array.isArray(val) && val.length > 0) return val as QuestionType[];
    return ["multiple-choice"];
  });
  const [difficulty, setDifficulty] = useState<Difficulty>(() => {
    const val = draftRecord.difficulty;
    if (
      typeof val === "string" &&
      (difficulties as readonly string[]).includes(val)
    ) {
      return val as Difficulty;
    }
    return "medium";
  });
  const [outputLanguage, setOutputLanguage] = useState(() => {
    const val = draftRecord.outputLanguage;
    if (
      typeof val === "string" &&
      (outputLanguages as readonly string[]).includes(val)
    ) {
      return val;
    }
    return defaults.outputLanguage;
  });
  const [objectives, setObjectives] = useState(() => {
    const val = draftRecord.learningObjectives;
    if (Array.isArray(val)) return val.join("\n");
    return "";
  });

  const range = gradeRanges[educationLevel];
  const clampedGrade = Math.max(range.min, Math.min(range.max, grade));

  const handleLevelChange = (level: EducationLevel) => {
    setEducationLevel(level);
    const newRange = gradeRanges[level];
    if (grade < newRange.min || grade > newRange.max) {
      setGrade(newRange.min);
    }
  };

  const fieldError = (field: string): string | undefined => {
    const fe = fieldErrors.find((e) => e.field === field);
    return fe ? `${fe.code}${fe.params ? ` (${JSON.stringify(fe.params)})` : ""}` : undefined;
  };

  const handleTypeToggle = (type: QuestionType) => {
    setSelectedTypes((prev) =>
      prev.includes(type)
        ? prev.length > 1
          ? prev.filter((t) => t !== type)
          : prev
        : [...prev, type],
    );
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const learningObjectives = objectives
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
    onSubmit({
      subject,
      topic,
      educationLevel,
      grade: clampedGrade,
      questionCount,
      questionTypes: selectedTypes,
      difficulty,
      outputLanguage,
      learningObjectives,
    });
  };

  return (
    <form className={styles.form} onSubmit={handleSubmit}>
      <fieldset className={styles.section}>
        <legend className={styles.sectionTitle}>
          {page.sectionInput}
        </legend>

        <div className={styles.field}>
          <label className={styles.label} htmlFor="qg-subject">
            {page.subjectLabel}
          </label>
          <input
            id="qg-subject"
            className={styles.input}
            type="text"
            required
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder={page.subjectPlaceholder}
            aria-invalid={fieldError("subject") ? "true" : undefined}
          />
          {fieldError("subject") && (
            <p className={styles.fieldError}>{fieldError("subject")}</p>
          )}
        </div>

        <div className={styles.field}>
          <label className={styles.label} htmlFor="qg-topic">
            {page.topicLabel}
          </label>
          <input
            id="qg-topic"
            className={styles.input}
            type="text"
            required
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder={page.topicPlaceholder}
            aria-invalid={fieldError("topic") ? "true" : undefined}
          />
          {fieldError("topic") && (
            <p className={styles.fieldError}>{fieldError("topic")}</p>
          )}
        </div>

        <div className={styles.field}>
          <label className={styles.label} htmlFor="qg-level">
            {page.educationLevelLabel}
          </label>
          <select
            id="qg-level"
            className={styles.select}
            value={educationLevel}
            onChange={(e) =>
              handleLevelChange(e.target.value as EducationLevel)
            }
          >
            {educationLevels.map((level) => (
              <option key={level} value={level}>
                {labels.educationLevels[level]}
              </option>
            ))}
          </select>
        </div>

        <div className={styles.field}>
          <label className={styles.label} htmlFor="qg-grade">
            {page.gradeLabel}
          </label>
          <input
            id="qg-grade"
            className={styles.input}
            type="number"
            min={range.min}
            max={range.max}
            value={clampedGrade}
            onChange={(e) => setGrade(Number(e.target.value))}
            aria-invalid={fieldError("grade") ? "true" : undefined}
          />
          {fieldError("grade") && (
            <p className={styles.fieldError}>{fieldError("grade")}</p>
          )}
        </div>

        <div className={styles.field}>
          <label className={styles.label} htmlFor="qg-count">
            {page.questionCountLabel}
          </label>
          <input
            id="qg-count"
            className={styles.input}
            type="number"
            min={1}
            max={50}
            value={questionCount}
            onChange={(e) => setQuestionCount(Number(e.target.value))}
            aria-invalid={fieldError("questionCount") ? "true" : undefined}
          />
          {fieldError("questionCount") && (
            <p className={styles.fieldError}>
              {fieldError("questionCount")}
            </p>
          )}
        </div>

        <div className={styles.field}>
          <span className={styles.label}>{page.questionTypesLabel}</span>
          <div className={styles.checkboxGroup}>
            {questionTypes.map((type) => (
              <label key={type} className={styles.checkboxItem}>
                <input
                  type="checkbox"
                  checked={selectedTypes.includes(type)}
                  onChange={() => handleTypeToggle(type)}
                />
                {page.questionTypeLabels[type]}
              </label>
            ))}
          </div>
          {fieldError("questionTypes") && (
            <p className={styles.fieldError}>
              {fieldError("questionTypes")}
            </p>
          )}
        </div>

        <div className={styles.field}>
          <label className={styles.label} htmlFor="qg-difficulty">
            {page.difficultyLabel}
          </label>
          <select
            id="qg-difficulty"
            className={styles.select}
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value as Difficulty)}
          >
            {difficulties.map((d) => (
              <option key={d} value={d}>
                {page.difficultyOptions[d]}
              </option>
            ))}
          </select>
        </div>

        <div className={styles.field}>
          <label className={styles.label} htmlFor="qg-lang">
            {page.outputLanguageLabel}
          </label>
          <select
            id="qg-lang"
            className={styles.select}
            value={outputLanguage}
            onChange={(e) => setOutputLanguage(e.target.value)}
          >
            {outputLanguages.map((lang) => (
              <option key={lang} value={lang}>
                {labels.outputLanguages[lang]}
              </option>
            ))}
          </select>
        </div>

        <div className={styles.field}>
          <label className={styles.label} htmlFor="qg-objectives">
            {page.learningObjectivesLabel}
          </label>
          <textarea
            id="qg-objectives"
            className={styles.textarea}
            value={objectives}
            onChange={(e) => setObjectives(e.target.value)}
            placeholder={page.learningObjectivesPlaceholder}
          />
        </div>
      </fieldset>

      <div className={styles.actions}>
        <Button variant="primary" type="submit">
          {page.generate}
        </Button>
      </div>
    </form>
  );
}

function QuizReview({
  quiz,
  labels,
  page,
  onRegenerate,
  onAccept,
}: {
  quiz: Quiz;
  labels: ReturnType<typeof useMessages>["labels"];
  page: ReturnType<typeof useMessages>["pages"]["quizGenerator"];
  onRegenerate: () => void;
  onAccept: () => void;
}) {
  return (
    <>
      <div className={styles.reviewHeader}>
        <h2>{page.reviewTitle}</h2>
        <p>{page.reviewDescription}</p>
      </div>
      <p className={styles.quizTitle}>{quiz.title}</p>
      <div className={styles.questionList}>
        {quiz.questions.map((q, i) => (
          <QuestionCard
            key={i}
            index={i}
            total={quiz.questions.length}
            question={q}
            labels={labels}
            page={page}
          />
        ))}
      </div>
      <div className={styles.actions}>
        <Button variant="primary" onClick={onAccept}>
          {page.acceptAndSave}
        </Button>
        <Button onClick={onRegenerate}>{page.regenerate}</Button>
      </div>
    </>
  );
}

function QuestionCard({
  index,
  total,
  question,
  labels,
  page,
}: {
  index: number;
  total: number;
  question: QuizQuestion;
  labels: ReturnType<typeof useMessages>["labels"];
  page: ReturnType<typeof useMessages>["pages"]["quizGenerator"];
}) {
  return (
    <div className={styles.questionItem}>
      <div className={styles.questionHeader}>
        <span>
          {page.question} {index + 1} {page.of} {total}
        </span>
        <span className={styles.typeBadge}>
          {labels.questionTypes[question.type]}
        </span>
      </div>
      <p className={styles.questionPrompt}>{question.prompt}</p>
      {question.type === "multiple-choice" && (
        <ul className={styles.optionList}>
          {question.options.map((opt, i) => (
            <li
              key={i}
              className={
                i === question.correctOption
                  ? styles.optionCorrect
                  : styles.optionItem
              }
            >
              {String.fromCharCode(65 + i)}. {opt}
            </li>
          ))}
        </ul>
      )}
      {question.type === "true-false" && (
        <p className={styles.answerRow}>
          <span className={styles.answerLabel}>
            {question.answer ? page.answerTrue : page.answerFalse}
          </span>
          {question.explanation && <> — {question.explanation}</>}
        </p>
      )}
      {question.type === "short-answer" && (
        <p className={styles.answerRow}>
          <span className={styles.answerLabel}>{page.sampleAnswerLabel} </span>
          {question.sampleAnswer}
        </p>
      )}
      {question.type === "essay" && question.guidance && (
        <p className={styles.answerRow}>
          <span className={styles.answerLabel}>{page.guidanceLabel} </span>
          {question.guidance}
        </p>
      )}
      {question.type === "multiple-choice" && question.explanation && (
        <p className={styles.answerRow}>{question.explanation}</p>
      )}
    </div>
  );
}
