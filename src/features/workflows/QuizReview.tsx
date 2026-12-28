import { format, type useMessages } from "../../i18n";
import type { ProviderSummary } from "../../domain/providers";
import type { Quiz } from "../../domain/quiz/output";
import { Button } from "../../components/ui/Button";
import { QuizQuestionView } from "./QuizQuestionView";
import styles from "./QuizGeneratorPage.module.css";

export function QuizReview({
  quiz,
  labels,
  page,
  runnerSummary,
  saving = false,
  onEdit,
  onRegenerate,
  onAccept,
}: {
  quiz: Quiz;
  labels: ReturnType<typeof useMessages>["labels"];
  page: ReturnType<typeof useMessages>["pages"]["quizGenerator"];
  runnerSummary?: ProviderSummary;
  saving?: boolean;
  onEdit?: () => void;
  onRegenerate: () => void;
  onAccept: () => void;
}) {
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
      <p className={styles.quizTitle}>{quiz.title}</p>
      <QuizQuestionView quiz={quiz} defaultShowAnswers />
      <div className={styles.actions}>
        <Button variant="primary" disabled={saving} onClick={onAccept}>
          {saving ? page.saving : page.acceptAndSave}
        </Button>
        <Button disabled={saving} onClick={onRegenerate}>
          {page.regenerate}
        </Button>
        {onEdit && (
          <Button variant="ghost" disabled={saving} onClick={onEdit}>
            {page.editDetails}
          </Button>
        )}
      </div>
    </>
  );
}
