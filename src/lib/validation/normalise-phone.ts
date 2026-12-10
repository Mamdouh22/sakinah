/**
 * The single entry point for Egyptian mobile numbers: the login lookup, the uniqueness check and every
 * stored value all go through `normaliseMobile`, so the same person is never stored two ways.
 * Stored form: +201XXXXXXXXX. Display form: 01XXXXXXXXX.
 */

const ARABIC_INDIC = "٠١٢٣٤٥٦٧٨٩";
const PERSIAN = "۰۱۲۳۴۵۶۷۸۹";

/** Converts Arabic-Indic and Persian digits to Western digits. */
export function toWesternDigits(input: string): string {
  return input.replace(/[٠-٩۰-۹]/g, (d) => {
    const a = ARABIC_INDIC.indexOf(d);
    return String(a >= 0 ? a : PERSIAN.indexOf(d));
  });
}

// 010, 011, 012 or 015, then eight more digits.
const LOCAL = /^01[0125]\d{8}$/;
// +20, the leading 0 dropped: 10, 11, 12 or 15, then eight more digits. No other prefix is accepted.
const INTERNATIONAL = /^\+20(1[0125]\d{8})$/;

/** Returns `+201XXXXXXXXX`, or null when the input is not an Egyptian mobile number. */
export function normaliseMobile(input: string): string | null {
  const compact = toWesternDigits(input).replace(/[\s-]/g, "");
  if (LOCAL.test(compact)) return `+20${compact.slice(1)}`;
  const m = INTERNATIONAL.exec(compact);
  return m ? `+20${m[1]}` : null;
}

/** `+201XXXXXXXXX` to `01XXXXXXXXX`, the form users see. */
export function displayMobile(normalised: string): string {
  return `0${normalised.replace(/^\+20/, "")}`;
}
