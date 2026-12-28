import type { useMessages } from "../../i18n";
import type { Quiz, QuizQuestion } from "../../domain/quiz/output";
import { Button } from "../../components/ui/Button";
import styles from "./QuizGeneratorPage.module.css";

export function QuizReview({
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
