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
