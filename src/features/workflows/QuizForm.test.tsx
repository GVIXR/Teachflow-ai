// @vitest-environment happy-dom
import { describe, expect, it, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import type { ComponentProps, ReactElement } from "react";
import { I18nProvider, useMessages } from "../../i18n";
import { QuizForm } from "./QuizForm";
import type { FieldError } from "../../domain/core/validation";

function wrap(ui: ReactElement) {
  return render(<I18nProvider>{ui}</I18nProvider>);
}

function FormWithMessages(
  props: Omit<ComponentProps<typeof QuizForm>, "labels" | "page">,
) {
  const m = useMessages();
  return <QuizForm {...props} labels={m.labels} page={m.pages.quizGenerator} />;
}

const baseProps = {
  defaults: { educationLevel: "primary" as const, outputLanguage: "en" },
  fieldErrors: [] as FieldError[],
  draft: {},
  onSubmit: vi.fn(),
};

describe("QuizForm", () => {
  afterEach(() => {
    cleanup();
  });

  it("renders subject, topic, education level, grade, and generate button", () => {
    wrap(<FormWithMessages {...baseProps} />);

    expect(screen.getByLabelText("Subject")).toBeTruthy();
    expect(screen.getByLabelText("Topic")).toBeTruthy();
    expect(screen.getByLabelText("Education Level")).toBeTruthy();
    expect(document.getElementById("qg-grade")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Generate Quiz" })).toBeTruthy();
  });

  it("displays localized field validation errors", () => {
    const errors: FieldError[] = [{ field: "subject", code: "required" }];
    wrap(<FormWithMessages {...baseProps} fieldErrors={errors} />);

    expect(screen.getByText("This field is required.")).toBeTruthy();
  });

  it("calls onSubmit with form data when submitted", () => {
    const onSubmit = vi.fn();
    wrap(<FormWithMessages {...baseProps} onSubmit={onSubmit} />);

    fireEvent.change(document.getElementById("qg-subject")!, {
      target: { value: "Math" },
    });
    fireEvent.change(document.getElementById("qg-topic")!, {
      target: { value: "Algebra" },
    });

    const form = document.getElementById("qg-subject")!.closest("form")!;
    fireEvent.submit(form);

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        subject: "Math",
        topic: "Algebra",
        educationLevel: "primary",
        grade: 1,
        questionCount: 5,
        questionTypes: ["multiple-choice"],
        difficulty: "medium",
        outputLanguage: "en",
        learningObjectives: [],
      }),
    );
  });

  it("clamps grade to valid range when education level changes", () => {
    wrap(<FormWithMessages {...baseProps} />);

    const gradeInput = document.getElementById("qg-grade") as HTMLInputElement;
    expect(gradeInput.value).toBe("1");

    fireEvent.change(document.getElementById("qg-level")!, {
      target: { value: "lower-secondary" },
    });

    expect(gradeInput.value).toBe("7");
  });

  it("does not deselect the last remaining question type", () => {
    wrap(<FormWithMessages {...baseProps} />);

    const checkboxes = screen.getAllByRole("checkbox") as HTMLInputElement[];
    const mcCheckbox = checkboxes[0];
    expect(mcCheckbox.checked).toBe(true);

    fireEvent.click(mcCheckbox);

    expect(mcCheckbox.checked).toBe(true);
  });
});
