import type { ReactNode } from "react";
import { Button } from "../../components/ui/Button";
import type { FieldError } from "../../domain/core/validation";
import {
  questionField,
  quizEditLimits,
  removeOption,
} from "../../domain/quiz/edit";
import type { QuizQuestion } from "../../domain/quiz/output";
import { format, formatFieldError, useMessages } from "../../i18n";
import styles from "./QuestionEditor.module.css";

const letter = (index: number) => String.fromCharCode(65 + index);

/** The id of a form control, from its field name. */
export function controlId(field: string): string {
  return `qg-edit-${field.replace(/\./g, "-")}`;
}

/** A labelled text field that shows its own problems. */
export function TextField({
  field,
  label,
  value,
  problems,
  multiline = false,
  hideLabel = false,
  onChange,
}: {
  field: string;
  label: string;
  value: string;
  problems: readonly FieldError[];
  multiline?: boolean;
  hideLabel?: boolean;
  onChange: (value: string) => void;
}) {
  const m = useMessages();
  const problem = problems.find((p) => p.field === field);
  const id = controlId(field);
  const errorId = `${id}-error`;
  const control = {
    id,
    value,
    "aria-label": hideLabel ? label : undefined,
    "aria-invalid": problem ? ("true" as const) : undefined,
    "aria-describedby": problem ? errorId : undefined,
  };

  return (
    <div className={hideLabel ? styles.optionField : styles.field}>
      {!hideLabel && (
        <label htmlFor={id} className={styles.label}>
          {label}
        </label>
      )}
      {multiline ? (
        <textarea
          {...control}
          className={styles.textarea}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : (
        <input
          {...control}
          type="text"
          className={styles.input}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
      {problem && (
        <p id={errorId} className={styles.fieldError}>
          {formatFieldError(problem, m)}
        </p>
      )}
    </div>
  );
}

export function QuestionEditor({
  index,
  question,
  problems,
  onChange,
  onDone,
}: {
  index: number;
  question: QuizQuestion;
  problems: readonly FieldError[];
  onChange: (next: QuizQuestion) => void;
  onDone: () => void;
}) {
  const m = useMessages();
  const page = m.pages.quizGenerator;
  const editor = page.editor;
  const field = (name: string) => questionField(index, name);

  let answer: ReactNode;
  switch (question.type) {
    case "multiple-choice":
      answer = (
        <fieldset className={styles.optionGroup}>
          <legend className={styles.label}>{editor.options}</legend>
          <p className={styles.hint}>{editor.optionsHint}</p>
          {question.options.map((option, i) => {
            const correct = question.correctOption === i;
            return (
              <div key={i} className={styles.optionRow}>
                <input
                  type="radio"
                  name={controlId(field("correctOption"))}
                  aria-label={format(editor.markCorrect, { letter: letter(i) })}
                  checked={correct}
                  onChange={() => onChange({ ...question, correctOption: i })}
                />
                <TextField
                  hideLabel
                  field={field(`options.${i}`)}
                  label={format(editor.option, { letter: letter(i) })}
                  value={option}
                  problems={problems}
                  onChange={(value) =>
                    onChange({
                      ...question,
                      options: question.options.map((o, j) =>
                        j === i ? value : o,
                      ),
                    })
                  }
                />
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={
                    correct ||
                    question.options.length <= quizEditLimits.minOptions
                  }
                  aria-label={format(editor.removeOption, {
                    letter: letter(i),
                  })}
                  onClick={() => onChange(removeOption(question, i))}
                >
                  {editor.remove}
                </Button>
              </div>
            );
          })}
          <Button
            size="sm"
            disabled={question.options.length >= quizEditLimits.maxOptions}
            onClick={() =>
              onChange({ ...question, options: [...question.options, ""] })
            }
          >
            {editor.addOption}
          </Button>
        </fieldset>
      );
      break;
    case "true-false":
      answer = (
        <fieldset className={styles.optionGroup}>
          <legend className={styles.label}>{editor.answer}</legend>
          <div className={styles.choices}>
            {[true, false].map((value) => (
              <label key={String(value)} className={styles.choice}>
                <input
                  type="radio"
                  name={controlId(field("answer"))}
                  checked={question.answer === value}
                  onChange={() => onChange({ ...question, answer: value })}
                />
                {value ? page.answerTrue : page.answerFalse}
              </label>
            ))}
          </div>
        </fieldset>
      );
      break;
    case "short-answer":
      answer = (
        <TextField
          multiline
          field={field("sampleAnswer")}
          label={page.sampleAnswerLabel}
          value={question.sampleAnswer}
          problems={problems}
          onChange={(sampleAnswer) => onChange({ ...question, sampleAnswer })}
        />
      );
      break;
    case "essay":
      answer = (
        <TextField
          multiline
          field={field("guidance")}
          label={page.guidanceLabel}
          value={question.guidance ?? ""}
          problems={problems}
          onChange={(guidance) => onChange({ ...question, guidance })}
        />
      );
  }

  return (
    <div className={styles.questionEditor}>
      <div className={styles.editorHeader}>
        <h3 className={styles.editorTitle}>
          {page.question} {index + 1} · {m.labels.questionTypes[question.type]}
        </h3>
        <Button size="sm" variant="primary" onClick={onDone}>
          {editor.done}
        </Button>
      </div>
      <TextField
        multiline
        field={field("prompt")}
        label={editor.prompt}
        value={question.prompt}
        problems={problems}
        onChange={(prompt) => onChange({ ...question, prompt })}
      />
      {answer}
      {(question.type === "multiple-choice" ||
        question.type === "true-false") && (
        <TextField
          field={field("explanation")}
          label={page.explanationLabel}
          value={question.explanation ?? ""}
          problems={problems}
          onChange={(explanation) => onChange({ ...question, explanation })}
        />
      )}
    </div>
  );
}
