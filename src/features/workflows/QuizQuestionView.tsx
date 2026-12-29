import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "../../components/ui/Button";
import { Icon } from "../../components/ui/Icon";
import { format, useMessages } from "../../i18n";
import { formatQuizText, quizTextFilename } from "../../domain/quiz/formatText";
import type { Quiz, QuizQuestion } from "../../domain/quiz/output";
import { canShowInPdf } from "../../domain/quiz/pdfText";
import { exportQuizDocx, exportQuizPdf } from "./exportQuiz";
import styles from "./QuizQuestionView.module.css";

/**
 * Shared full-width, compact 2-column quiz sheet used by both QuizReview and
 * ResourceDetail. Supports toggling the answer key and copying/downloading
 * plain text (student copy or teacher answer key).
 */
export function QuizQuestionView({
  quiz,
  defaultShowAnswers = true,
  heading,
  replaceQuestion,
  questionActions,
}: {
  quiz: Quiz;
  defaultShowAnswers?: boolean;
  heading?: string;
  /** Shown full width instead of a question, e.g. its editor. */
  replaceQuestion?: (index: number) => ReactNode;
  /** Shown at the bottom of each question card. */
  questionActions?: (index: number) => ReactNode;
}) {
  const m = useMessages();
  const qg = m.pages.quizGenerator;
  const labels = m.labels;

  const [showAnswers, setShowAnswers] = useState(defaultShowAnswers);
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">(
    "idle",
  );
  const [exportState, setExportState] = useState<
    "idle" | "pdf" | "docx" | "error" | "pdf-symbols"
  >("idle");
  const timerRef = useRef<number | undefined>(undefined);

  useEffect(
    () => () => {
      if (timerRef.current !== undefined) {
        window.clearTimeout(timerRef.current);
      }
    },
    [],
  );

  const textLabels = () => ({
    question: qg.question,
    of: qg.of,
    answerKeyHeading: qg.answerKeyHeading,
    studentLine: qg.studentLine,
    answerLabel: qg.answerLabel,
    answerTrue: qg.answerTrue,
    answerFalse: qg.answerFalse,
    sampleAnswerLabel: qg.sampleAnswerLabel,
    guidanceLabel: qg.guidanceLabel,
    explanationLabel: qg.explanationLabel,
    questionTypes: labels.questionTypes,
  });

  const buildText = () =>
    formatQuizText(quiz, {
      includeAnswers: showAnswers,
      labels: textLabels(),
    });

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(buildText());
      setCopyState("copied");
    } catch {
      setCopyState("failed");
    }
    if (timerRef.current !== undefined) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => setCopyState("idle"), 2500);
  };

  const handleDownloadTxt = () => {
    const text = buildText();
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = quizTextFilename(quiz.title, showAnswers);
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleExportPdf = async () => {
    if (!canShowInPdf(buildText())) {
      setExportState("pdf-symbols");
      return;
    }
    setExportState("pdf");
    try {
      await exportQuizPdf(quiz, {
        includeAnswers: showAnswers,
        labels: textLabels(),
      });
      setExportState("idle");
    } catch {
      setExportState("error");
    }
  };

  const handleExportDocx = async () => {
    setExportState("docx");
    try {
      await exportQuizDocx(quiz, {
        includeAnswers: showAnswers,
        labels: textLabels(),
      });
      setExportState("idle");
    } catch {
      setExportState("error");
    }
  };

  const total = quiz.questions.length;

  return (
    <div>
      <div className={styles.toolbar}>
        <div className={styles.toolbarGroup}>
          {heading && <strong>{heading}</strong>}
          <Button
            size="sm"
            variant={showAnswers ? "soft" : "secondary"}
            aria-pressed={showAnswers}
            onClick={() => setShowAnswers((prev) => !prev)}
          >
            <Icon name={showAnswers ? "eye" : "eyeOff"} size={16} />
            {showAnswers ? qg.hideAnswerKey : qg.showAnswerKey}
          </Button>
        </div>
        <div className={styles.toolbarGroup}>
          <Button size="sm" onClick={handleCopy}>
            <Icon name={copyState === "copied" ? "check" : "copy"} size={16} />
            {copyState === "copied" ? qg.copiedTxt : qg.copyTxt}
          </Button>
          <Button
            size="sm"
            variant="soft"
            disabled={exportState === "pdf" || exportState === "docx"}
            onClick={handleExportPdf}
          >
            <Icon name="download" size={16} />
            {exportState === "pdf" ? qg.exporting : qg.downloadPdf}
          </Button>
          <Button
            size="sm"
            disabled={exportState === "pdf" || exportState === "docx"}
            onClick={handleExportDocx}
          >
            <Icon name="download" size={16} />
            {exportState === "docx" ? qg.exporting : qg.downloadDocx}
          </Button>
          <Button size="sm" onClick={handleDownloadTxt}>
            <Icon name="download" size={16} />
            {showAnswers ? qg.downloadAnswerKeyTxt : qg.downloadStudentTxt}
          </Button>
          {(exportState === "error" || exportState === "pdf-symbols") && (
            <span className={styles.copyError} role="alert">
              {exportState === "error" ? qg.exportError : qg.pdfSymbolsError}
            </span>
          )}
          {copyState === "failed" && (
            <span className={styles.copyError} role="alert">
              {qg.copyFailed}
            </span>
          )}
          {copyState === "copied" && (
            <span className={styles.copyStatus} role="status">
              {qg.copiedTxt}
            </span>
          )}
        </div>
      </div>

      <ol className={styles.grid}>
        {quiz.questions.map((q, i) => {
          const replacement = replaceQuestion?.(i);
          return replacement ? (
            <li key={i} className={styles.fullWidth}>
              {replacement}
            </li>
          ) : (
            <li key={i}>
              <QuestionCard
                question={q}
                actions={questionActions?.(i)}
                showAnswers={showAnswers}
                correctLabel={qg.correctLabel}
                questionHeader={format(qg.questionOf, {
                  index: i + 1,
                  total,
                })}
                typeLabel={labels.questionTypes[q.type]}
                answerTrue={qg.answerTrue}
                answerFalse={qg.answerFalse}
                sampleAnswerLabel={qg.sampleAnswerLabel}
                guidanceLabel={qg.guidanceLabel}
                explanationLabel={qg.explanationLabel}
              />
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function QuestionCard({
  question,
  actions,
  showAnswers,
  correctLabel,
  questionHeader,
  typeLabel,
  answerTrue,
  answerFalse,
  sampleAnswerLabel,
  guidanceLabel,
  explanationLabel,
}: {
  question: QuizQuestion;
  actions?: ReactNode;
  showAnswers: boolean;
  correctLabel: string;
  questionHeader: string;
  typeLabel: string;
  answerTrue: string;
  answerFalse: string;
  sampleAnswerLabel: string;
  guidanceLabel: string;
  explanationLabel: string;
}) {
  const hasFooter =
    showAnswers &&
    ((question.type === "multiple-choice" && Boolean(question.explanation)) ||
      question.type === "true-false" ||
      question.type === "short-answer" ||
      (question.type === "essay" && Boolean(question.guidance)));

  return (
    <article className={styles.card}>
      <div className={styles.cardHeader}>
        <span className={styles.questionNum}>{questionHeader}</span>
        <span className={styles.typeBadge}>{typeLabel}</span>
      </div>

      <p className={styles.prompt}>{question.prompt}</p>

      {question.type === "multiple-choice" && (
        <ul className={styles.optionList}>
          {question.options.map((opt, oi) => {
            const isCorrect = showAnswers && oi === question.correctOption;
            return (
              <li
                key={oi}
                className={isCorrect ? styles.optionCorrect : styles.optionItem}
              >
                <span className={styles.optionText}>
                  {String.fromCharCode(65 + oi)}. {opt}
                </span>
                {isCorrect && (
                  <span className={styles.correctCue}>
                    <Icon name="check" size={14} />
                    {correctLabel}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {hasFooter && (
        <div className={styles.answerBlock}>
          {question.type === "multiple-choice" && question.explanation && (
            <p className={styles.answerRow}>
              <span className={styles.answerLabel}>{explanationLabel} </span>
              {question.explanation}
            </p>
          )}
          {question.type === "true-false" && (
            <>
              <p className={styles.answerRow}>
                <span className={styles.answerLabel}>
                  {question.answer ? answerTrue : answerFalse}
                </span>
              </p>
              {question.explanation && (
                <p className={styles.answerRow}>
                  <span className={styles.answerLabel}>
                    {explanationLabel}{" "}
                  </span>
                  {question.explanation}
                </p>
              )}
            </>
          )}
          {question.type === "short-answer" && (
            <p className={styles.answerRow}>
              <span className={styles.answerLabel}>{sampleAnswerLabel} </span>
              {question.sampleAnswer}
            </p>
          )}
          {question.type === "essay" && question.guidance && (
            <p className={styles.answerRow}>
              <span className={styles.answerLabel}>{guidanceLabel} </span>
              {question.guidance}
            </p>
          )}
        </div>
      )}
      {actions && <div className={styles.cardActions}>{actions}</div>}
    </article>
  );
}
