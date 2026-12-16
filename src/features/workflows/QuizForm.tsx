import { useState, type FormEvent } from "react";
import { Button } from "../../components/ui/Button";
import type { useMessages } from "../../i18n";
import type { FieldError } from "../../domain/core/validation";
import {
  educationLevels,
  gradeRanges,
  outputLanguages,
  type EducationLevel,
} from "../../domain/education";
import {
  difficulties,
  questionTypes,
  type Difficulty,
  type QuestionType,
} from "../../domain/quiz/input";
import styles from "./QuizGeneratorPage.module.css";

export function QuizForm({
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
    return fe
      ? `${fe.code}${fe.params ? ` (${JSON.stringify(fe.params)})` : ""}`
      : undefined;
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
            <p className={styles.fieldError}>{fieldError("questionCount")}</p>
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
