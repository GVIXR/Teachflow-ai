import type { QuizQuestion } from "../../domain/quiz/output";
import { useMessages } from "../../i18n";
import { Badge } from "../ui/Badge";
import styles from "./QuizQuestionCard.module.css";

interface QuizQuestionCardProps {
  index: number;
  total: number;
  question: QuizQuestion;
  showAnswers?: boolean;
}

export function QuizQuestionCard({
  index,
  total,
  question,
  showAnswers = true,
}: QuizQuestionCardProps) {
  const m = useMessages();
  const labels = m.labels;
  const page = m.pages.quizGenerator;

  return (
    <article className={styles.questionItem}>
      <div className={styles.questionHeader}>
        <span>
          {page.question} {index + 1} {page.of} {total}
        </span>
        <Badge variant="muted" size="sm">
          {labels.questionTypes[question.type]}
        </Badge>
      </div>
      <p className={styles.questionPrompt}>{question.prompt}</p>

      {question.type === "multiple-choice" && (
        <ul className={styles.optionList}>
          {question.options.map((opt, i) => {
            const isCorrect = showAnswers && i === question.correctOption;
            return (
              <li
                key={i}
                className={isCorrect ? styles.optionCorrect : styles.optionItem}
              >
                <span className={styles.optionLetter}>
                  {String.fromCharCode(65 + i)}.
                </span>{" "}
                {opt}
                {isCorrect && (
                  <span className={styles.correctTag}>
                    {" "}
                    ({m.pages.resources.detail.correctAnswerTag})
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {showAnswers && question.type === "true-false" && (
        <p className={styles.answerRow}>
          <span className={styles.answerLabel}>
            {m.pages.resources.detail.answerLabel}{" "}
          </span>
          {question.answer ? page.answerTrue : page.answerFalse}
          {question.explanation && <> — {question.explanation}</>}
        </p>
      )}

      {showAnswers && question.type === "short-answer" && (
        <p className={styles.answerRow}>
          <span className={styles.answerLabel}>{page.sampleAnswerLabel} </span>
          {question.sampleAnswer}
        </p>
      )}

      {showAnswers && question.type === "essay" && question.guidance && (
        <p className={styles.answerRow}>
          <span className={styles.answerLabel}>{page.guidanceLabel} </span>
          {question.guidance}
        </p>
      )}

      {showAnswers &&
        question.type === "multiple-choice" &&
        question.explanation && (
          <p className={styles.answerRow}>
            <span className={styles.answerLabel}>
              {m.pages.resources.detail.explanationLabel}{" "}
            </span>
            {question.explanation}
          </p>
        )}
    </article>
  );
}
