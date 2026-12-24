/**
 * Every limit of the onboarding rules in one place (brief.md section 8; spec Q3, confirmed by the owner 2026-12-13).
 * The rules, the database checks and the tests all read these numbers.
 */
export const NAME_MAX_LENGTH = 100;
export const YEARS_MIN = 0;
export const YEARS_MAX = 60;
export const SPECIALTIES_MIN = 1;
export const SPECIALTIES_MAX = 5;
export const REASON_MIN = 10;
export const REASON_MAX = 500;
export const CERTIFICATES_MAX = 5;
/** 4 MB, one file per request (owner decision 2026-12-13). */
export const MAX_DOCUMENT_BYTES = 4_194_304;
export const ALLOWED_DOCUMENT_TYPES = ["image/jpeg", "image/png", "application/pdf"] as const;
export type DocumentContentType = (typeof ALLOWED_DOCUMENT_TYPES)[number];
/** 2 to 5 letters, an optional dash, 3 to 8 digits (brief.md section 8). Same pattern as data-model.md `application_versions.licence_number`. */
export const LICENCE_PATTERN = /^[A-Z]{2,5}-?[0-9]{3,8}$/;

/**
 * Availability limits (slice 004, spec FR-002, FR-003). Minutes after midnight, Africa/Cairo wall-clock time.
 * The 06:00 to 22:00 window bounds the START of a slot only (spec Edge Cases); 22:00 itself is allowed.
 * The duration range is also a database CHECK in drizzle/0009 (defence in depth, research R-05).
 */
export const SLOT_WINDOW_START_MINUTE = 6 * 60;
export const SLOT_WINDOW_END_MINUTE = 22 * 60;
export const SLOT_STEP_MINUTES = 15;
export const SLOT_DURATION_MIN = 30;
export const SLOT_DURATION_MAX = 120;

/** The private note on a day off or block (slice 004, FR-010, FR-016): optional, at most this many characters after trimming. */
export const CLOSURE_REASON_MAX = 200;
