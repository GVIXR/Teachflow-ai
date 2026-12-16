import { describe, expect, it, vi } from "vitest";
import { err, ok } from "../../domain/core/result";
import { appError } from "../../domain/core/errors";
import { saveAndAccept } from "./quizSave";

describe("saveAndAccept", () => {
  it("does not accept when saving fails", async () => {
    const accept = vi.fn(() => ok(undefined));
    const saved = await saveAndAccept(
      async () => err(appError("storage_failed", "Disk full")),
      accept,
    );
    expect(saved).toBe(false);
    expect(accept).not.toHaveBeenCalled();
  });

  it("accepts only after saving succeeds", async () => {
    const order: string[] = [];
    const saved = await saveAndAccept(
      async () => {
        order.push("save");
        return ok(undefined);
      },
      () => {
        order.push("accept");
        return ok(undefined);
      },
    );
    expect(saved).toBe(true);
    expect(order).toEqual(["save", "accept"]);
  });
});
