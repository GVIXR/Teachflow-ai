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
import { QuizQuestionCard } from "../../components/quiz/QuizQuestionCard";
import { formatFieldError, useMessages } from "../../i18n";
import { appError, type AppError } from "../../domain/core/errors";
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
import { formatQuizMarkdown } from "../../domain/quiz/export";
import {
  parseStoredQuiz,
  type Quiz,
  type QuizQuestion,
} from "../../domain/quiz/output";
import { quizWorkflow } from "../../domain/quiz/definition";
import { createQuizExecutor } from "./quizExecutor";
import { createWorkflowSession } from "../../domain/workflow/session";
import { loadPreferences, saveResource } from "../../lib/storage";
import { useNavigate } from "../../lib/navigation";
import { saveAndAccept } from "./quizSave";
import { listProviders } from "../../lib/providers";
import {
  resolveWorkflowRoute,
  shouldTriggerFallback,
} from "../../domain/routing";
import styles from "./QuizGeneratorPage.module.css";

type PagePhase =
  | "loading"
  | "ready"
  | "no-provider"
  | "no-credential"
  | "stale-config"
  | "error";

export function QuizGeneratorPage() {
  const m = useMessages();
  const page = m.pages.quizGenerator;
  const labels = m.labels;
  const navigate = useNavigate();

  const [phase, setPhase] = useState<PagePhase>("loading");
  const [loadError, setLoadError] = useState<AppError | null>(null);
  const [activeProvider, setActiveProvider] = useState<ProviderConfig | null>(
    null,
  );
  const [fallbackProvider, setFallbackProvider] =
    useState<ProviderConfig | null>(null);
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

    Promise.all([loadPreferences(), listProviders()]).then(
      async ([prefsResult, providersResult]) => {
        if (!active) return;

        if (!prefsResult.ok) {
          setLoadError(prefsResult.error);
          setPhase("error");
          return;
        }
        if (!providersResult.ok) {
          setLoadError(providersResult.error);
          setPhase("error");
          return;
        }

        const prefs = prefsResult.value;
        setDefaults({
          educationLevel: prefs.defaultEducationLevel,
          outputLanguage: prefs.defaultOutputLanguage,
        });

        const route = resolveWorkflowRoute(
          quizWorkflow.id,
          prefs,
          providersResult.value,
        );

        if (route.primaryStale) {
          setPhase("stale-config");
          return;
        }

        if (!route.primary) {
          setPhase("no-provider");
          return;
        }

        const provider = route.primary;
        if (requiresCredential(provider) && provider.credential !== "stored") {
          setActiveProvider(provider);
          setFallbackProvider(null);
          setPhase("no-credential");
          return;
        }

        setActiveProvider(provider);
        setFallbackProvider(route.fallback);
        setPhase("ready");
      },
    );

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

  if (phase === "stale-config") {
    return (
      <Page title={page.title} description={page.description}>
        <EmptyState
          title={page.noProvider}
          body={page.staleConfig}
          action={
            <div className={styles.emptyActions}>
              <Button variant="primary" onClick={() => navigate("settings")}>
                {page.goToSettings}
              </Button>
              <Button onClick={reload}>{m.states.reload}</Button>
            </div>
          }
        />
      </Page>
    );
  }

  if (phase === "no-provider") {
    return (
      <Page title={page.title} description={page.description}>
        <EmptyState
          title={page.noProvider}
          body={page.noProviderHint}
          action={
            <Button variant="primary" onClick={() => navigate("aiProviders")}>
              {page.goToProviders}
            </Button>
          }
        />
      </Page>
    );
  }

  if (phase === "no-credential") {
    return (
      <Page title={page.title} description={page.description}>
        <EmptyState
          title={page.noCredential}
          body={page.noCredentialHint}
          action={
            <Button variant="primary" onClick={() => navigate("aiProviders")}>
              {page.goToProviders}
            </Button>
          }
        />
      </Page>
    );
  }

  return (
    <Page title={page.title} description={page.description}>
      <QuizWorkflow
        key={`${activeProvider!.id}-${loadTrigger}`}
        provider={activeProvider!}
        fallbackProvider={fallbackProvider}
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
  fallbackProvider,
  defaults,
  labels,
  page,
  onReset,
}: {
  provider: ProviderConfig;
  fallbackProvider: ProviderConfig | null;
  defaults: { educationLevel: EducationLevel | null; outputLanguage: string };
  labels: ReturnType<typeof useMessages>["labels"];
  page: ReturnType<typeof useMessages>["pages"]["quizGenerator"];
  onReset: () => void;
}) {
  const m = useMessages();
  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const resourceIdRef = useRef<string | null>(null);

  const [useFallback, setUseFallback] = useState(false);

  // Track whether a run has ever started, so we can distinguish the initial
  // draft from a draft reached by editing after a failed or fallback run.
  const hasEverStartedRef = useRef(false);

  const primarySession = useMemo(
    () =>
      createWorkflowSession(quizWorkflow, createQuizExecutor(provider.id), {
        executionId: crypto.randomUUID(),
      }),
    [provider.id],
  );

  const noopSession = useMemo(
    () =>
      createWorkflowSession(
        quizWorkflow,
        async (_req, signal) => {
          if (signal.aborted) throw appError("cancelled", "Cancelled.");
          throw appError("cancelled", "No fallback configured.");
        },
        { executionId: "noop" },
      ),
    [],
  );

  const fallbackSession = useMemo(
    () =>
      fallbackProvider
        ? createWorkflowSession(
            quizWorkflow,
            createQuizExecutor(fallbackProvider.id),
            { executionId: crypto.randomUUID() },
          )
        : null,
    [fallbackProvider],
  );

  const activeFallbackSession = fallbackSession ?? noopSession;

  const primaryState = useSyncExternalStore(
    primarySession.subscribe,
    primarySession.getState,
  );
  const fallbackState = useSyncExternalStore(
    activeFallbackSession.subscribe,
    activeFallbackSession.getState,
  );

  const state = useFallback && fallbackSession ? fallbackState : primaryState;
  const session =
    useFallback && fallbackSession ? activeFallbackSession : primarySession;

  // Reset to primary when the user deliberately goes back to draft (via Edit).
  // This gives the primary provider another chance rather than permanently
  // committing to fallback for the rest of the workflow's lifetime.
  // Guarded by hasEverStartedRef so it does not fire on the initial render.
  useEffect(() => {
    if (state.status === "running") {
      hasEverStartedRef.current = true;
    }
    if (state.status === "draft" && hasEverStartedRef.current && useFallback) {
      setUseFallback(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.status]);

  useEffect(() => {
    if (
      primaryState.status === "failed" &&
      !useFallback &&
      fallbackSession !== null &&
      shouldTriggerFallback(primaryState.error.code)
    ) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional one-time fallback trigger
      setUseFallback(true);
      void fallbackSession.submit(primaryState.input as unknown);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [primaryState.status]);

  const handleSubmit = useCallback(
    (raw: Record<string, unknown>) => {
      session.submit(raw);
    },
    [session],
  );

  const persistAndAccept = useCallback(
    async (resource: ReturnType<typeof createQuizResource>) => {
      setSaving(true);
      setSaveError(false);
      const ok = await saveAndAccept(
        () => saveResource(resource),
        () => session.accept(),
      );
      setSaving(false);
      if (!ok) {
        setSaveError(true);
        return;
      }
      resourceIdRef.current = null;
    },
    [session],
  );

  const handleAccept = useCallback(
    async (quizToSave: Quiz) => {
      if (state.status !== "review" || saving) return;
      if (!resourceIdRef.current) {
        resourceIdRef.current = crypto.randomUUID();
      }
      const resource = createQuizResource({
        id: resourceIdRef.current,
        now: new Date().toISOString(),
        input: state.input,
        quiz: quizToSave,
        origin: {
          workflowId: quizWorkflow.id,
          workflowVersion: quizWorkflow.version,
          executionId: session.executionId,
          provider: summarizeProvider(
            useFallback && fallbackProvider ? fallbackProvider : provider,
          ),
        },
      });
      await persistAndAccept(resource);
    },
    [
      state,
      saving,
      session,
      provider,
      useFallback,
      fallbackProvider,
      persistAndAccept,
    ],
  );

  const handleRegenerate = useCallback(() => {
    resourceIdRef.current = null;
    setSaveError(false);
    session.regenerate();
  }, [session]);

  const handleEditParameters = useCallback(() => {
    resourceIdRef.current = null;
    setSaveError(false);
    session.edit();
  }, [session]);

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

  const fallbackBanner =
    useFallback && fallbackProvider ? (
      <p className={styles.fallbackBanner}>
        {page.fallbackBanner.replace("{{name}}", fallbackProvider.label)}
      </p>
    ) : null;

  if (state.status === "review") {
    return (
      <>
        {fallbackBanner}
        <QuizReview
          key={`${state.attempt}-${state.finishedAt}`}
          quiz={state.output}
          page={page}
          saving={saving}
          saveError={saveError}
          onRegenerate={handleRegenerate}
          onEditParameters={handleEditParameters}
          onAccept={handleAccept}
        />
      </>
    );
  }

  if (state.status === "accepted") {
    return (
      <div className={styles.successBanner}>
        {fallbackBanner}
        <h2>{page.acceptedTitle}</h2>
        <p>{page.acceptedBody}</p>
        <div className={styles.successActions}>
          <Button variant="primary" onClick={() => navigate("resources")}>
            {page.goToResources}
          </Button>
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
          <Button onClick={() => session.edit()}>{page.editParameters}</Button>
        </div>
      </>
    );
  }

  if (state.status === "cancelled") {
    return (
      <div className={styles.actions}>
        <Button onClick={() => session.regenerate()}>{page.regenerate}</Button>
        <Button onClick={() => session.edit()}>{page.editParameters}</Button>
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
  const [educationLevel, setEducationLevel] =
    useState<EducationLevel>(initLevel);
  const [grade, setGrade] = useState(() => {
    const val = draftRecord.grade;
    if (typeof val === "number") return val;
    return gradeRanges[initLevel()].min;
  });
  const [questionCountText, setQuestionCountText] = useState(() => {
    const val = draftRecord.questionCount;
    return typeof val === "number" ? String(val) : "5";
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

  const m = useMessages();

  const fieldError = (field: string): string | undefined => {
    const fe = fieldErrors.find((e) => e.field === field);
    return fe ? formatFieldError(fe, m.validation) : undefined;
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
    const parsedCount =
      questionCountText.trim() === "" ? "" : Number(questionCountText);
    onSubmit({
      subject,
      topic,
      educationLevel,
      grade: clampedGrade,
      questionCount: parsedCount,
      questionTypes: selectedTypes,
      difficulty,
      outputLanguage,
      learningObjectives,
    });
  };

  const gradeOptions = Array.from(
    { length: range.max - range.min + 1 },
    (_, i) => range.min + i,
  );

  return (
    <form className={styles.form} onSubmit={handleSubmit} noValidate>
      <fieldset className={styles.section}>
        <legend className={styles.sectionTitle}>{page.sectionInput}</legend>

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
          <select
            id="qg-grade"
            className={styles.select}
            value={clampedGrade}
            onChange={(e) => setGrade(Number(e.target.value))}
            aria-invalid={fieldError("grade") ? "true" : undefined}
          >
            {gradeOptions.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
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
            value={questionCountText}
            onChange={(e) => setQuestionCountText(e.target.value)}
            aria-describedby="qg-count-hint"
            aria-invalid={fieldError("questionCount") ? "true" : undefined}
          />
          <p id="qg-count-hint" className={styles.hint}>
            {page.questionCountHint}
          </p>
          {fieldError("questionCount") && (
            <p className={styles.fieldError}>{fieldError("questionCount")}</p>
          )}
        </div>

        <div className={styles.field}>
          <span className={styles.label}>{page.questionTypesLabel}</span>
          <div className={styles.checkboxGroup}>
            {questionTypes.map((type) => {
              const checked = selectedTypes.includes(type);
              const isLastSelected = checked && selectedTypes.length === 1;
              return (
                <label key={type} className={styles.checkboxItem}>
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={isLastSelected}
                    onChange={() => handleTypeToggle(type)}
                  />
                  {page.questionTypeLabels[type]}
                </label>
              );
            })}
          </div>
          {selectedTypes.length === 1 && (
            <p className={styles.hint}>{page.questionTypeMinHint}</p>
          )}
          {fieldError("questionTypes") && (
            <p className={styles.fieldError}>{fieldError("questionTypes")}</p>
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
            aria-invalid={fieldError("learningObjectives") ? "true" : undefined}
          />
          {fieldError("learningObjectives") && (
            <p className={styles.fieldError}>
              {fieldError("learningObjectives")}
            </p>
          )}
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
  page,
  saving,
  saveError,
  onRegenerate,
  onEditParameters,
  onAccept,
}: {
  quiz: Quiz;
  page: ReturnType<typeof useMessages>["pages"]["quizGenerator"];
  saving: boolean;
  saveError: boolean;
  onRegenerate: () => void;
  onEditParameters: () => void;
  onAccept: (quiz: Quiz) => void;
}) {
  const m = useMessages();
  const detail = m.pages.resources.detail;
  const [draftQuiz, setDraftQuiz] = useState<Quiz>(quiz);
  const [editingTitle, setEditingTitle] = useState(false);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [validationError, setValidationError] = useState(false);
  const [copyState, setCopyState] = useState<"idle" | "copied" | "error">(
    "idle",
  );

  const updateQuestion = (index: number, nextQuestion: QuizQuestion) => {
    setDraftQuiz((prev) => ({
      ...prev,
      questions: prev.questions.map((q, i) => (i === index ? nextQuestion : q)),
    }));
    setValidationError(false);
  };

  const handleSaveClick = () => {
    const parsed = parseStoredQuiz(draftQuiz);
    if (!parsed.ok) {
      setValidationError(true);
      return;
    }
    setValidationError(false);
    onAccept(parsed.value);
  };

  const handleCopyMarkdown = async () => {
    try {
      const md = formatQuizMarkdown(draftQuiz, {
        answerTrue: page.answerTrue,
        answerFalse: page.answerFalse,
        answerLabel: detail.answerLabel,
        sampleAnswerLabel: page.sampleAnswerLabel,
        guidanceLabel: page.guidanceLabel,
        explanationLabel: detail.explanationLabel,
      });
      await navigator.clipboard.writeText(md);
      setCopyState("copied");
      setTimeout(() => setCopyState("idle"), 2000);
    } catch {
      setCopyState("error");
    }
  };

  return (
    <>
      <div className={styles.reviewHeader}>
        <div className={styles.reviewTopRow}>
          <div>
            <h2>{page.reviewTitle}</h2>
            <p>{page.reviewDescription}</p>
          </div>
          <div className={styles.exportActions}>
            <Button size="sm" onClick={handleCopyMarkdown}>
              {copyState === "copied"
                ? detail.copiedMarkdown
                : detail.copyMarkdown}
            </Button>
            <Button size="sm" onClick={() => window.print()}>
              {detail.printQuiz}
            </Button>
          </div>
        </div>
        {copyState === "error" && (
          <p className={styles.errorMessage} role="alert">
            {detail.copyError}
          </p>
        )}
      </div>

      <div className={styles.quizTitleRow}>
        {editingTitle ? (
          <div className={styles.titleEditBox}>
            <label htmlFor="qg-edit-title" className={styles.label}>
              {page.quizTitleLabel}
            </label>
            <div className={styles.inlineEditRow}>
              <input
                id="qg-edit-title"
                type="text"
                className={styles.input}
                value={draftQuiz.title}
                onChange={(e) => {
                  setDraftQuiz((prev) => ({ ...prev, title: e.target.value }));
                  setValidationError(false);
                }}
              />
              <Button size="sm" onClick={() => setEditingTitle(false)}>
                {page.doneEditing}
              </Button>
            </div>
          </div>
        ) : (
          <>
            <p className={styles.quizTitle}>{draftQuiz.title}</p>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setEditingTitle(true)}
            >
              {page.editQuestion}
            </Button>
          </>
        )}
      </div>

      <div className={styles.questionList}>
        {draftQuiz.questions.map((q, i) => (
          <div key={i} className={styles.editableQuestionBlock}>
            {editingIndex === i ? (
              <QuestionEditor
                index={i}
                question={q}
                page={page}
                detail={detail}
                onChange={(nextQ) => updateQuestion(i, nextQ)}
                onDone={() => setEditingIndex(null)}
              />
            ) : (
              <div className={styles.questionCardWrap}>
                <QuizQuestionCard
                  index={i}
                  total={draftQuiz.questions.length}
                  question={q}
                />
                <div className={styles.cardEditToolbar}>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={saving}
                    onClick={() => setEditingIndex(i)}
                  >
                    {page.editQuestion}
                  </Button>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      {validationError && (
        <p className={styles.errorMessage} role="alert">
          {page.reviewValidationError}
        </p>
      )}
      {saveError && (
        <p className={styles.errorMessage} role="alert">
          {page.saveError}
        </p>
      )}
      <div className={styles.actions}>
        <Button variant="primary" onClick={handleSaveClick} disabled={saving}>
          {saving
            ? page.savingQuiz
            : saveError
              ? page.retrySave
              : page.acceptAndSave}
        </Button>
        <Button onClick={onRegenerate} disabled={saving}>
          {page.regenerate}
        </Button>
        <Button onClick={onEditParameters} disabled={saving}>
          {page.editParameters}
        </Button>
      </div>
    </>
  );
}

function QuestionEditor({
  index,
  question,
  page,
  detail,
  onChange,
  onDone,
}: {
  index: number;
  question: QuizQuestion;
  page: ReturnType<typeof useMessages>["pages"]["quizGenerator"];
  detail: ReturnType<typeof useMessages>["pages"]["resources"]["detail"];
  onChange: (next: QuizQuestion) => void;
  onDone: () => void;
}) {
  const promptId = `qg-edit-prompt-${index}`;

  return (
    <div className={styles.questionEditor}>
      <div className={styles.editorHeader}>
        <span className={styles.label}>
          {page.question} {index + 1}
        </span>
        <Button size="sm" variant="primary" onClick={onDone}>
          {page.doneEditing}
        </Button>
      </div>

      <div className={styles.field}>
        <label htmlFor={promptId} className={styles.label}>
          {page.questionPromptLabel}
        </label>
        <textarea
          id={promptId}
          className={styles.textarea}
          value={question.prompt}
          onChange={(e) => onChange({ ...question, prompt: e.target.value })}
        />
      </div>

      {question.type === "multiple-choice" && (
        <>
          <div className={styles.field}>
            <span className={styles.label}>{page.correctOptionLabel}</span>
            <div className={styles.mcOptionsEdit}>
              {question.options.map((opt, optIdx) => (
                <div key={optIdx} className={styles.mcOptionRow}>
                  <input
                    type="radio"
                    name={`qg-correct-${index}`}
                    aria-label={`${page.correctOptionLabel} ${String.fromCharCode(65 + optIdx)}`}
                    checked={question.correctOption === optIdx}
                    onChange={() =>
                      onChange({ ...question, correctOption: optIdx })
                    }
                  />
                  <input
                    type="text"
                    className={styles.input}
                    value={opt}
                    aria-label={`${String.fromCharCode(65 + optIdx)}`}
                    onChange={(e) =>
                      onChange({
                        ...question,
                        options: question.options.map((o, j) =>
                          j === optIdx ? e.target.value : o,
                        ),
                      })
                    }
                  />
                </div>
              ))}
            </div>
          </div>
          <div className={styles.field}>
            <label htmlFor={`qg-exp-${index}`} className={styles.label}>
              {detail.explanationLabel}
            </label>
            <input
              id={`qg-exp-${index}`}
              type="text"
              className={styles.input}
              value={question.explanation ?? ""}
              onChange={(e) =>
                onChange({
                  ...question,
                  explanation: e.target.value || undefined,
                })
              }
            />
          </div>
        </>
      )}

      {question.type === "true-false" && (
        <>
          <div className={styles.field}>
            <span className={styles.label}>{detail.answerLabel}</span>
            <div className={styles.checkboxGroup}>
              <label className={styles.checkboxItem}>
                <input
                  type="radio"
                  name={`qg-tf-${index}`}
                  checked={question.answer === true}
                  onChange={() => onChange({ ...question, answer: true })}
                />
                {page.answerTrue}
              </label>
              <label className={styles.checkboxItem}>
                <input
                  type="radio"
                  name={`qg-tf-${index}`}
                  checked={question.answer === false}
                  onChange={() => onChange({ ...question, answer: false })}
                />
                {page.answerFalse}
              </label>
            </div>
          </div>
          <div className={styles.field}>
            <label htmlFor={`qg-tf-exp-${index}`} className={styles.label}>
              {detail.explanationLabel}
            </label>
            <input
              id={`qg-tf-exp-${index}`}
              type="text"
              className={styles.input}
              value={question.explanation ?? ""}
              onChange={(e) =>
                onChange({
                  ...question,
                  explanation: e.target.value || undefined,
                })
              }
            />
          </div>
        </>
      )}

      {question.type === "short-answer" && (
        <div className={styles.field}>
          <label htmlFor={`qg-sa-${index}`} className={styles.label}>
            {page.sampleAnswerLabel}
          </label>
          <textarea
            id={`qg-sa-${index}`}
            className={styles.textarea}
            value={question.sampleAnswer}
            onChange={(e) =>
              onChange({ ...question, sampleAnswer: e.target.value })
            }
          />
        </div>
      )}

      {question.type === "essay" && (
        <div className={styles.field}>
          <label htmlFor={`qg-essay-${index}`} className={styles.label}>
            {page.guidanceLabel}
          </label>
          <textarea
            id={`qg-essay-${index}`}
            className={styles.textarea}
            value={question.guidance ?? ""}
            onChange={(e) =>
              onChange({
                ...question,
                guidance: e.target.value || undefined,
              })
            }
          />
        </div>
      )}
    </div>
  );
}
