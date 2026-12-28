import { useState } from "react";
import { useMessages } from "../../i18n";
import { formatQuizMarkdown } from "../../domain/quiz/export";
import {
  parseStoredQuiz,
  type Quiz,
  type QuizQuestion,
} from "../../domain/quiz/output";
import { QuizQuestionCard } from "../../components/quiz/QuizQuestionCard";
import { Button } from "../../components/ui/Button";
import styles from "./QuizGeneratorPage.module.css";

export function QuizReview({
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
