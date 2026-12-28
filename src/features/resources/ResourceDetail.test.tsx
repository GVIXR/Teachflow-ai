// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type { Resource } from "../../domain/resources";
import { I18nProvider } from "../../i18n";
import { deleteResource, getResource } from "../../lib/storage";
import { ResourceDetail } from "./ResourceDetail";

vi.mock("../../lib/storage", () => ({
  getResource: vi.fn(),
  deleteResource: vi.fn(),
}));

const mockGet = vi.mocked(getResource);
const mockDelete = vi.mocked(deleteResource);

const resource: Resource<"quiz"> = {
  id: "r1",
  kind: "quiz",
  title: "Earth science review",
  content: {
    title: "Earth science review",
    questions: [
      {
        type: "multiple-choice",
        prompt: "Which planet is closest to the Sun?",
        options: ["Venus", "Mercury", "Mars"],
        correctOption: 1,
        explanation: "Mercury has the closest orbit.",
      },
      {
        type: "true-false",
        prompt: "The Moon is a planet.",
        answer: false,
        explanation: "The Moon orbits Earth.",
      },
      {
        type: "short-answer",
        prompt: "Name Earth's natural satellite.",
        sampleAnswer: "The Moon.",
      },
      {
        type: "essay",
        prompt: "Explain Earth's seasons.",
        guidance: "Discuss axial tilt and orbit.",
      },
    ],
  },
  metadata: {
    createdAt: "2025-01-01T00:00:00.000Z",
    updatedAt: "2025-01-02T00:00:00.000Z",
    language: "en",
    subject: "Science",
    topic: "Space",
    educationLevel: "lower-secondary",
    grade: 7,
    tags: ["astronomy"],
    origin: {
      workflowId: "quiz-generator",
      workflowVersion: 1,
      executionId: "run-1",
      provider: {
        providerId: "provider-1",
        label: "TutorCloud",
        kind: "cloud",
        model: "model-1",
      },
    },
  },
};

function renderDetail(onBack = vi.fn(), onDeleted = vi.fn()) {
  render(
    <I18nProvider>
      <ResourceDetail id="r1" onBack={onBack} onDeleted={onDeleted} />
    </I18nProvider>,
  );
  return { onBack, onDeleted };
}

describe("ResourceDetail", () => {
  beforeEach(() => {
    mockGet.mockReset();
    mockDelete.mockReset();
    mockGet.mockResolvedValue({ ok: true, value: resource });
    mockDelete.mockResolvedValue({ ok: true, value: true });
  });

  afterEach(() => cleanup());

  it("renders every question type with its saved key and supporting content", async () => {
    renderDetail();

    expect(
      await screen.findByText("Which planet is closest to the Sun?"),
    ).toBeTruthy();
    expect(screen.getByText("Venus")).toBeTruthy();
    expect(screen.getByText("Mercury")).toBeTruthy();
    expect(screen.getByText(/Correct/)).toBeTruthy();
    expect(screen.getByText("Mercury has the closest orbit.")).toBeTruthy();
    expect(screen.getAllByText(/False/)).toHaveLength(2);
    expect(screen.getByText(/orbits Earth/)).toBeTruthy();
    expect(screen.getByText("The Moon.")).toBeTruthy();
    expect(screen.getByText("Discuss axial tilt and orbit.")).toBeTruthy();
  });

  it("hides answer material when the answer-key toggle is off and restores it", async () => {
    renderDetail();
    await screen.findByText(/Correct/);

    fireEvent.click(screen.getByRole("button", { name: "Hide answer key" }));

    expect(screen.queryByText(/Correct/)).toBeNull();
    expect(screen.queryByText("Mercury has the closest orbit.")).toBeNull();
    expect(screen.queryByText("The Moon orbits Earth.")).toBeNull();
    expect(screen.getByText("Mercury")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Show answer key" }));
    expect(await screen.findByText(/Correct/)).toBeTruthy();
  });

  it("keeps metadata, provenance, and back behavior", async () => {
    const { onBack } = renderDetail();
    expect(await screen.findByText("Science")).toBeTruthy();
    expect(screen.getByText("Space")).toBeTruthy();
    expect(screen.getByText("TutorCloud (Cloud)")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Back to list/ }));
    expect(onBack).toHaveBeenCalledOnce();
  });

  it("renders safely when optional explanation and essay guidance are absent", async () => {
    mockGet.mockResolvedValue({
      ok: true,
      value: {
        ...resource,
        content: {
          title: resource.title,
          questions: [
            {
              type: "multiple-choice",
              prompt: "Pick a star.",
              options: ["Sun", "Stone"],
              correctOption: 0,
            },
            { type: "essay", prompt: "Describe the sky." },
          ],
        },
      },
    });
    renderDetail();

    expect(await screen.findByText("Pick a star.")).toBeTruthy();
    expect(screen.getByText("Sun")).toBeTruthy();
    expect(screen.getByText("Describe the sky.")).toBeTruthy();
    expect(screen.queryByText("Explanation:")).toBeNull();
    expect(screen.queryByText("Guidance:")).toBeNull();
  });

  it("triggers the HTML download with a safe filename", async () => {
    const createDescriptor = Object.getOwnPropertyDescriptor(
      URL,
      "createObjectURL",
    );
    const revokeDescriptor = Object.getOwnPropertyDescriptor(
      URL,
      "revokeObjectURL",
    );
    const createObjectURL = vi.fn(() => "blob:quiz-export");
    const revokeObjectURL = vi.fn();
    Object.defineProperty(URL, "createObjectURL", {
      configurable: true,
      value: createObjectURL,
    });
    Object.defineProperty(URL, "revokeObjectURL", {
      configurable: true,
      value: revokeObjectURL,
    });
    const downloadedNames: string[] = [];
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        downloadedNames.push(this.download);
      });

    try {
      renderDetail();
      await screen.findByText("Which planet is closest to the Sun?");
      fireEvent.click(screen.getByRole("button", { name: "Download HTML" }));

      expect(createObjectURL).toHaveBeenCalledOnce();
      expect(downloadedNames).toHaveLength(1);
      expect(downloadedNames[0]).toMatch(
        /^quiz-earth-science-review-\d{4}-\d{2}-\d{2}\.html$/,
      );
      await waitFor(() => expect(revokeObjectURL).toHaveBeenCalledOnce());
    } finally {
      clickSpy.mockRestore();
      if (createDescriptor) {
        Object.defineProperty(URL, "createObjectURL", createDescriptor);
      } else {
        Reflect.deleteProperty(URL, "createObjectURL");
      }
      if (revokeDescriptor) {
        Object.defineProperty(URL, "revokeObjectURL", revokeDescriptor);
      } else {
        Reflect.deleteProperty(URL, "revokeObjectURL");
      }
    }
  });

  it("falls back to a data URL when object URLs cannot be created", async () => {
    const createDescriptor = Object.getOwnPropertyDescriptor(
      URL,
      "createObjectURL",
    );
    const createObjectURL = vi.fn(() => {
      throw new Error("object URLs are unavailable");
    });
    Object.defineProperty(URL, "createObjectURL", {
      configurable: true,
      value: createObjectURL,
    });
    const downloadedHrefs: string[] = [];
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        downloadedHrefs.push(this.href);
      });

    try {
      renderDetail();
      await screen.findByText("Which planet is closest to the Sun?");
      fireEvent.click(screen.getByRole("button", { name: "Download CSV" }));

      expect(createObjectURL).toHaveBeenCalledOnce();
      expect(downloadedHrefs).toHaveLength(1);
      expect(downloadedHrefs[0]).toMatch(/^data:text\/csv;charset=utf-8,/);
      expect(
        screen.queryByText("Could not create the export file."),
      ).toBeNull();
    } finally {
      clickSpy.mockRestore();
      if (createDescriptor) {
        Object.defineProperty(URL, "createObjectURL", createDescriptor);
      } else {
        Reflect.deleteProperty(URL, "createObjectURL");
      }
    }
  });

  it("opens the print dialog from the print action", async () => {
    const printDescriptor = Object.getOwnPropertyDescriptor(window, "print");
    const printSpy = vi.fn();
    Object.defineProperty(window, "print", {
      configurable: true,
      value: printSpy,
    });

    try {
      renderDetail();
      await screen.findByText("Which planet is closest to the Sun?");
      const printButton = screen.getByRole("button", { name: "Print" });
      expect(printButton.closest('[data-print-hidden="true"]')).toBeTruthy();
      fireEvent.click(printButton);

      expect(printSpy).toHaveBeenCalledOnce();
    } finally {
      if (printDescriptor) {
        Object.defineProperty(window, "print", printDescriptor);
      } else {
        Reflect.deleteProperty(window, "print");
      }
    }
  });

  it("confirms deletion before calling storage", async () => {
    const { onDeleted } = renderDetail();
    await screen.findByText("Earth science review");

    fireEvent.click(screen.getByRole("button", { name: "Delete Resource" }));
    const dialog = screen.getByRole("alertdialog");
    expect(dialog.textContent).toContain('Delete "Earth science review"?');
    expect(mockDelete).not.toHaveBeenCalled();

    fireEvent.click(
      within(dialog).getByRole("button", { name: "Delete Resource" }),
    );
    await waitFor(() => expect(onDeleted).toHaveBeenCalledOnce());
    expect(mockDelete).toHaveBeenCalledWith("r1");
  });
});
