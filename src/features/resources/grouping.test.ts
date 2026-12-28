import { describe, expect, it } from "vitest";
import type { ResourceSummary } from "../../domain/resources";
import { dateGroup, groupByDate } from "./grouping";

// Local-time dates so the test holds in any time zone.
const now = new Date(2026, 11, 25, 9, 30);
const at = (y: number, mo: number, d: number, h = 12) =>
  new Date(y, mo, d, h).toISOString();

function summary(id: string, updatedAt: string): ResourceSummary {
  return {
    id,
    kind: "quiz",
    title: id,
    subject: "Science",
    language: "en",
    createdAt: updatedAt,
    updatedAt,
  };
}

describe("dateGroup", () => {
  it("uses calendar days, not 24-hour windows", () => {
    expect(dateGroup(at(2026, 11, 25, 0), now)).toBe("today");
    expect(dateGroup(at(2026, 11, 24, 23), now)).toBe("yesterday");
    expect(dateGroup(at(2026, 11, 19), now)).toBe("week");
    expect(dateGroup(at(2026, 11, 18), now)).toBe("month");
    expect(dateGroup(at(2026, 10, 26), now)).toBe("month");
    expect(dateGroup(at(2026, 10, 25), now)).toBe("older");
  });

  it("treats future and unreadable dates safely", () => {
    expect(dateGroup(at(2026, 11, 26), now)).toBe("today");
    expect(dateGroup("not a date", now)).toBe("older");
  });
});

describe("groupByDate", () => {
  it("keeps order and drops empty groups", () => {
    const groups = groupByDate(
      [
        summary("a", at(2026, 11, 25)),
        summary("b", at(2026, 11, 25)),
        summary("c", at(2026, 9, 1)),
      ],
      now,
    );
    expect(groups.map((g) => g.group)).toEqual(["today", "older"]);
    expect(groups[0].items.map((i) => i.id)).toEqual(["a", "b"]);
  });
});
