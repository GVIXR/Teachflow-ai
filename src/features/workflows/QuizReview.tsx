import { useEffect, useRef, useState } from "react";
import { Button } from "../../components/ui/Button";
import {
  blankQuestion,
  finishQuiz,
  questionField,
  quizEditLimits,
  quizProblems,
} from "../../domain/quiz/edit";
import { questionTypes, type QuestionType } from "../../domain/quiz/input";
import type { Quiz, QuizQuestion } from "../../domain/quiz/output";
import { format, formatFieldError, useMessages } from "../../i18n";
import type { ProviderSummary } from "../../domain/providers";
import { QuizQuestionView } from "./QuizQuestionView";
import { controlId, QuestionEditor, TextField } from "./QuestionEditor";
import styles from "./QuizGeneratorPage.module.css";

const editButtonId = (index: number) => `qg-edit-question-${index}`;
const TITLE_BUTTON_ID = "qg-edit-title-button";
const UNDO_BUTTON_ID = "qg-undo-remove";
const KEEP_BUTTON_ID = "qg-keep-edits";

type Discard = "regenerate" | "details";

/**
 * Review and edit before saving. The edited quiz lives in the workflow session
 * (`onChange`); only what is open or being confirmed is kept here.
 */
export function QuizReview({
  quiz,
  edited,
  labels,
  page,
  runnerSummary,
  saving,
  saveError,
  onChange,
  onRegenerate,
  onEditDetails,
  onAccept,
}: {
  quiz: Quiz;
  /** Whether the quiz differs from what the AI returned. */
  edited: boolean;
  labels: ReturnType<typeof useMessages>["labels"];
  page: ReturnType<typeof useMessages>["pages"]["quizGenerator"];
  runnerSummary?: ProviderSummary;
  saving: boolean;
  saveError: boolean;
  onChange: (quiz: Quiz) => void;
  onRegenerate: () => void;
  onEditDetails: () => void;
  onAccept: (quiz: Quiz) => void;
}) {
  const m = useMessages();
  const editor = page.editor;
  const [editingTitle, setEditingTitle] = useState(false);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [newType, setNewType] = useState<QuestionType>("multiple-choice");
  const [removed, setRemoved] = useState<{
    index: number;
    question: QuizQuestion;
  } | null>(null);
  const [discard, setDiscard] = useState<Discard | null>(null);
  // Problems appear after the first attempt to save, then update live.
  const [showProblems, setShowProblems] = useState(false);

  // Controls appear and disappear while editing: move the keyboard focus along.
  const focusNext = useRef<string | null>(null);
  useEffect(() => {
    if (!focusNext.current) return;
    document.getElementById(focusNext.current)?.focus();
    focusNext.current = null;
  });

  const problems = showProblems ? quizProblems(quiz) : [];
  const count = quiz.questions.length;

  const setQuestions = (questions: QuizQuestion[]) =>
    onChange({ ...quiz, questions });

  const openQuestion = (index: number) => {
    setEditingIndex(index);
    focusNext.current = controlId(questionField(index, "prompt"));
  };

  const addQuestion = () => {
    setQuestions([...quiz.questions, blankQuestion(newType)]);
    setRemoved(null);
    openQuestion(count);
  };

  const removeQuestion = (index: number) => {
    setRemoved({ index, question: quiz.questions[index] });
    setQuestions(quiz.questions.filter((_, i) => i !== index));
    setEditingIndex((open) =>
      open === null || open === index ? null : open > index ? open - 1 : open,
    );
    focusNext.current = UNDO_BUTTON_ID;
  };

  const undoRemove = () => {
    if (!removed) return;
    setQuestions([
      ...quiz.questions.slice(0, removed.index),
      removed.question,
      ...quiz.questions.slice(removed.index),
    ]);
    setEditingIndex((open) =>
      open !== null && open >= removed.index ? open + 1 : open,
    );
    focusNext.current = editButtonId(removed.index);
    setRemoved(null);
  };

  const save = () => {
    const finished = finishQuiz(quiz);
    if (finished.ok) {
      setShowProblems(false);
      onAccept(finished.value);
      return;
    }
    setShowProblems(true);
    // Open the first field that needs fixing.
    const { field } = finished.error[0];
    const index = Number(/^questions\.(\d+)\./.exec(field)?.[1] ?? NaN);
    if (field === "title") setEditingTitle(true);
    if (!Number.isNaN(index)) setEditingIndex(index);
    focusNext.current = controlId(field);
  };

  const discardEdits: Record<Discard, () => void> = {
    regenerate: onRegenerate,
    details: onEditDetails,
  };
  const leave = (how: Discard) => {
    if (!edited) {
      discardEdits[how]();
      return;
    }
    setDiscard(how);
    focusNext.current = KEEP_BUTTON_ID;
  };

  return (
    <>
      <div className={styles.reviewHeader}>
        <div>
          <h2>{page.reviewTitle}</h2>
          <p>{page.reviewDescription}</p>
        </div>
        {runnerSummary && (
          <span className={styles.provenance}>
            {format(page.generatedWith, {
              name: runnerSummary.label,
              model: runnerSummary.model,
              kind: labels.providerKinds[runnerSummary.kind],
            })}
          </span>
        )}
      </div>

      <fieldset className={styles.editArea} disabled={saving}>
        <div className={styles.quizTitleRow}>
          {editingTitle ? (
            <div className={styles.titleEditBox}>
              <TextField
                field="title"
                label={editor.titleLabel}
                value={quiz.title}
                problems={problems}
                onChange={(title) => onChange({ ...quiz, title })}
              />
              <Button
                size="sm"
                onClick={() => {
                  setEditingTitle(false);
                  focusNext.current = TITLE_BUTTON_ID;
                }}
              >
                {editor.done}
              </Button>
            </div>
          ) : (
            <>
              <p className={styles.quizTitle}>{quiz.title}</p>
              <Button
                id={TITLE_BUTTON_ID}
                size="sm"
                variant="ghost"
                aria-label={editor.editTitle}
                onClick={() => {
                  setEditingTitle(true);
                  focusNext.current = controlId("title");
                }}
              >
                {page.editQuestion}
              </Button>
            </>
          )}
        </div>

        <QuizQuestionView
          quiz={quiz}
          defaultShowAnswers
          replaceQuestion={(i) =>
            editingIndex === i && (
              <QuestionEditor
                index={i}
                question={quiz.questions[i]}
                problems={problems}
                onChange={(next) =>
                  setQuestions(
                    quiz.questions.map((q, j) => (j === i ? next : q)),
                  )
                }
                onDone={() => {
                  setEditingIndex(null);
                  focusNext.current = editButtonId(i);
                }}
              />
            )
          }
          questionActions={(i) => (
            <>
              {problems.some((p) =>
                p.field.startsWith(questionField(i, "")),
              ) && <p className={styles.incomplete}>{editor.incomplete}</p>}
              <Button
                id={editButtonId(i)}
                size="sm"
                variant="ghost"
                aria-label={format(editor.editNumber, { number: i + 1 })}
                onClick={() => openQuestion(i)}
              >
                {page.editQuestion}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                aria-label={format(editor.removeNumber, { number: i + 1 })}
                disabled={count <= quizEditLimits.minQuestions}
                onClick={() => removeQuestion(i)}
              >
                {editor.remove}
              </Button>
            </>
          )}
        />

        {removed && (
          <div className={styles.removedNotice}>
            <span role="status">
              {format(editor.removed, { number: removed.index + 1 })}
            </span>
            <Button id={UNDO_BUTTON_ID} size="sm" onClick={undoRemove}>
              {editor.undo}
            </Button>
          </div>
        )}

        <div className={styles.addQuestion}>
          <label htmlFor="qg-new-type" className={styles.label}>
            {editor.newType}
          </label>
          <select
            id="qg-new-type"
            className={styles.select}
            value={newType}
            onChange={(e) => setNewType(e.target.value as QuestionType)}
          >
            {questionTypes.map((type) => (
              <option key={type} value={type}>
                {labels.questionTypes[type]}
              </option>
            ))}
          </select>
          <Button
            disabled={count >= quizEditLimits.maxQuestions}
            aria-describedby="qg-add-hint"
            onClick={addQuestion}
          >
            {editor.add}
          </Button>
          <p id="qg-add-hint" className={styles.hint}>
            {format(editor.total, {
              count,
              max: quizEditLimits.maxQuestions,
            })}
          </p>
        </div>
      </fieldset>

      {problems.length > 0 && (
        <p className={styles.errorMessage} role="alert">
          {editor.problems}
          {problems
            .filter((p) => p.field === "questions")
            .map((p) => ` ${formatFieldError(p, m)}`)}
        </p>
      )}
      {saveError && (
        <p className={styles.errorMessage} role="alert">
          {page.saveError}
        </p>
      )}

      {discard ? (
        <div
          className={styles.discardBox}
          role="group"
          aria-labelledby="qg-discard-text"
        >
          <p id="qg-discard-text">{editor.discard}</p>
          <div className={styles.discardActions}>
            <Button
              id={KEEP_BUTTON_ID}
              variant="primary"
              onClick={() => {
                focusNext.current = `qg-${discard}`;
                setDiscard(null);
              }}
            >
              {editor.keep}
            </Button>
            <Button variant="danger" onClick={discardEdits[discard]}>
              {discard === "regenerate"
                ? editor.discardAndRegenerate
                : editor.discardAndEditDetails}
            </Button>
          </div>
        </div>
      ) : (
        <div className={styles.actions}>
          <Button variant="primary" onClick={save} disabled={saving}>
            {saving
              ? page.saving
              : saveError
                ? page.retrySave
                : page.acceptAndSave}
          </Button>
          <Button
            id="qg-regenerate"
            onClick={() => leave("regenerate")}
            disabled={saving}
          >
            {page.regenerate}
          </Button>
          <Button
            id="qg-details"
            onClick={() => leave("details")}
            disabled={saving}
          >
            {page.editDetails}
          </Button>
        </div>
      )}
    </>
  );
}
