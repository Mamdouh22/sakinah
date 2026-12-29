import { describe, expect, it } from "vitest";
import { calculateCreationDeadlines, calculateReviewDeadlines, classifyNotice, elapsedMilliseconds } from "@/lib/booking/notice";

const H = 3_600_000;
const NOW = new Date("2026-12-29T12:00:00.000Z");
const at = (ms: number) => new Date(NOW.getTime() + ms);

describe("booking notice and immutable deadlines", () => {
  it.each([
    [2 * H - 1, true, "not_bookable"],
    [2 * H, true, "short_notice"],
    [2 * H, false, "not_bookable"],
    [4 * H, true, "short_notice"],
    [4 * H, false, "not_bookable"],
    [14 * H, true, "short_notice"],
    [14 * H, false, "not_bookable"],
    [14 * H + 1, true, "standard"],
    [14 * H + 1, false, "standard"],
  ] as const)("classifies %i ms with opt-in %s", (delta, optIn, expected) => {
    expect(classifyNotice(NOW, at(delta), optIn)).toBe(expected);
  });

  it("uses the standard deadline at session minus 12 elapsed hours and the configured hold", () => {
    const created = NOW;
    const starts = at(20 * H);
    const deadlines = calculateCreationDeadlines(created, starts, 24, "standard");
    expect(deadlines?.configuredHoldExpiresAt).toEqual(at(24 * H));
    expect(deadlines?.standardReviewDeadlineAt).toEqual(at(8 * H));
    expect(deadlines?.uploadCutoffAt).toEqual(at(8 * H));
    expect(calculateCreationDeadlines(created, starts, 1, "standard")?.uploadCutoffAt).toEqual(at(H));
  });

  it.each([[24, 3 * H], [1, H]] as const)("short notice with %i hold hours cuts off at %i ms", (holdHours, expectedDelta) => {
    const deadlines = calculateCreationDeadlines(NOW, at(4 * H), holdHours, "short_notice");
    expect(deadlines?.uploadCutoffAt).toEqual(at(expectedDelta));
    expect(deadlines?.standardReviewDeadlineAt).toBeNull();
  });

  it("sets exactly two hours to a one-hour upload window", () => {
    expect(calculateCreationDeadlines(NOW, at(2 * H), 24, "short_notice")?.uploadCutoffAt).toEqual(at(H));
  });

  it("bounds short review at session start and escalates 30 minutes after upload", () => {
    const snapshot = calculateCreationDeadlines(NOW, at(4 * H), 24, "short_notice")!;
    const upload = at(3 * H - 1);
    const due = calculateReviewDeadlines({ ...snapshot, startsAt: at(4 * H) }, upload);
    expect(due).toEqual({ ok: true, reviewDueAt: at(4 * H - 1), escalateAt: at(3 * H + 30 * 60_000 - 1) });
    const nearStart = calculateReviewDeadlines({ ...snapshot, startsAt: at(3 * H + 30 * 60_000) }, upload);
    expect(nearStart.ok && nearStart.reviewDueAt).toEqual(at(3 * H + 30 * 60_000));
  });

  it("uses the stored standard deadline after upload and rejects upload at or after cutoff", () => {
    const snapshot = calculateCreationDeadlines(NOW, at(20 * H), 24, "standard")!;
    const upload = calculateReviewDeadlines({ ...snapshot, startsAt: at(20 * H) }, at(7 * H));
    expect(upload).toEqual({ ok: true, reviewDueAt: at(8 * H), escalateAt: at(8 * H) });
    expect(calculateReviewDeadlines({ ...snapshot, startsAt: at(20 * H) }, at(8 * H))).toEqual({ ok: false, code: "booking.unavailable" });
    expect(elapsedMilliseconds(NOW, snapshot.uploadCutoffAt)).toBe(8 * H);
  });
});
