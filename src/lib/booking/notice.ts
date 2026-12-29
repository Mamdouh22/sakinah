import { bookingHoldHours } from "@/lib/validation";

const HOUR = 60 * 60 * 1000;
const MINUTE = 60 * 1000;

export type NoticeClass = "standard" | "short_notice";
export type NoticeClassification = NoticeClass | "not_bookable";
export type CreationDeadlines = {
  noticeClass: NoticeClass;
  configuredHoldExpiresAt: Date;
  uploadCutoffAt: Date;
  standardReviewDeadlineAt: Date | null;
  reviewDueAt: null;
  escalateAt: null;
};
export type ReviewDeadlines =
  | { ok: true; reviewDueAt: Date; escalateAt: Date }
  | { ok: false; code: "booking.unavailable" };

const validInstant = (value: Date) => value instanceof Date && Number.isFinite(value.getTime());
const instant = (value: Date) => new Date(value.getTime());

/** Classifies from elapsed UTC milliseconds. Exactly 2h and exactly 14h are short notice. */
export function classifyNotice(now: Date, startsAt: Date, acceptsShortNotice: boolean): NoticeClassification {
  if (!validInstant(now) || !validInstant(startsAt)) return "not_bookable";
  const delta = startsAt.getTime() - now.getTime();
  if (delta < 2 * HOUR) return "not_bookable";
  if (delta <= 14 * HOUR) return acceptsShortNotice ? "short_notice" : "not_bookable";
  return "standard";
}

/** Creation-time deadlines are snapshots; all arithmetic is elapsed UTC time. */
export function calculateCreationDeadlines(
  createdAt: Date,
  startsAt: Date,
  holdHours: number,
  noticeClass: NoticeClass,
): CreationDeadlines | null {
  if (!validInstant(createdAt) || !validInstant(startsAt) || startsAt <= createdAt || !bookingHoldHours(holdHours).ok) return null;
  const configuredHoldExpiresAt = new Date(createdAt.getTime() + holdHours * HOUR);
  const standardReviewDeadlineAt = noticeClass === "standard" ? new Date(startsAt.getTime() - 12 * HOUR) : null;
  const lastAllowed = noticeClass === "standard"
    ? standardReviewDeadlineAt!.getTime()
    : startsAt.getTime() - HOUR;
  const uploadCutoffAt = new Date(Math.min(configuredHoldExpiresAt.getTime(), lastAllowed));
  if (uploadCutoffAt <= createdAt) return null;
  return {
    noticeClass,
    configuredHoldExpiresAt,
    uploadCutoffAt,
    standardReviewDeadlineAt,
    reviewDueAt: null,
    escalateAt: null,
  };
}

/** Upload deadlines use the immutable creation snapshot; reupload never moves its cutoff. */
export function calculateReviewDeadlines(
  snapshot: Pick<CreationDeadlines, "noticeClass" | "uploadCutoffAt" | "standardReviewDeadlineAt"> & { startsAt: Date },
  uploadedAt: Date,
): ReviewDeadlines {
  if (!validInstant(uploadedAt) || !validInstant(snapshot.startsAt) || uploadedAt >= snapshot.uploadCutoffAt) {
    return { ok: false, code: "booking.unavailable" };
  }
  if (snapshot.noticeClass === "standard") {
    const due = snapshot.standardReviewDeadlineAt;
    if (!due) return { ok: false, code: "booking.unavailable" };
    return { ok: true, reviewDueAt: instant(due), escalateAt: instant(due) };
  }
  const oneHourAfterUpload = uploadedAt.getTime() + HOUR;
  return {
    ok: true,
    reviewDueAt: new Date(Math.min(oneHourAfterUpload, snapshot.startsAt.getTime())),
    escalateAt: new Date(uploadedAt.getTime() + 30 * MINUTE),
  };
}

export function elapsedMilliseconds(from: Date, to: Date): number {
  if (!validInstant(from) || !validInstant(to)) throw new RangeError("Invalid UTC instant");
  return to.getTime() - from.getTime();
}
