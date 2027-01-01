import type { Result } from "../codes";
import { normaliseMobile, toWesternDigits } from "../normalise-phone";

export const BOOKING_PRICE_MIN_PIASTRES = 5_000;
export const BOOKING_PRICE_MAX_PIASTRES = 500_000;
export const BOOKING_HOLD_HOURS_MIN = 1;
export const BOOKING_HOLD_HOURS_MAX = 72;

export function bookingPrice(value: number): Result {
  if (!Number.isSafeInteger(value) || value < BOOKING_PRICE_MIN_PIASTRES || value > BOOKING_PRICE_MAX_PIASTRES || value % 100 !== 0) {
    return { ok: false, code: "booking.priceInvalid" };
  }
  return { ok: true, value: String(value) };
}

export function bookingHoldHours(value: number): Result {
  if (!Number.isInteger(value) || value < BOOKING_HOLD_HOURS_MIN || value > BOOKING_HOLD_HOURS_MAX) {
    return { ok: false, code: "booking.holdHoursInvalid" };
  }
  return { ok: true, value: String(value) };
}

export function bookingSettings(input: { priceIndividualMinor: number | null; priceCoupleMinor: number | null; holdHours: number }): Result {
  if (
    input.priceIndividualMinor === null ||
    input.priceCoupleMinor === null ||
    !bookingPrice(input.priceIndividualMinor).ok ||
    !bookingPrice(input.priceCoupleMinor).ok ||
    !bookingHoldHours(input.holdHours).ok
  ) return { ok: false, code: "booking.settingsMissing" };
  return { ok: true, value: "complete" };
}

export type SettingsValues = {
  priceIndividualMinor: number | null; priceCoupleMinor: number | null;
  policyAr: string | null; policyEn: string | null;
  holdHours: number; acceptsShortNotice: boolean;
  instapayAddress: string | null; vodafoneCashNumber: string | null;
};
export type SettingsField = keyof SettingsValues | "form";
export type SettingsValidation = { ok: true; value: SettingsValues } | { ok: false; field: SettingsField };
const settingsKeys = ["priceIndividualMinor", "priceCoupleMinor", "policyAr", "policyEn", "holdHours", "acceptsShortNotice", "instapayAddress", "vodafoneCashNumber"] as const;
// Trim only ordinary surrounding whitespace. Invisible format characters are refused, never cleaned.
export function instapay(value: string): string | null {
  if (/\p{Default_Ignorable_Code_Point}/u.test(value)) return null;
  const trimmed = value.trim();
  const at = trimmed.indexOf("@");
  return at > 0 && at === trimmed.lastIndexOf("@") && trimmed.slice(at + 1).toLowerCase() === "instapay" && !/[\s/\p{C}]/u.test(trimmed) ? trimmed : null;
}
export function bookingPolicy(value: unknown): boolean {
  return value === null || (typeof value === "string" && (value.trim() === "" || [...value].length <= 5000));
}
/** Settings drafts and creation readiness share this module on both sides of the server boundary. */
export function validateBookingSettings(input: unknown): SettingsValidation {
  if (!input || typeof input !== "object" || Array.isArray(input)) return { ok: false, field: "form" };
  const v = input as Record<string, unknown>;
  if (Object.keys(v).some(key => !(settingsKeys as readonly string[]).includes(key))) return { ok: false, field: "form" };
  for (const key of ["priceIndividualMinor", "priceCoupleMinor"] as const) {
    if (v[key] !== null && (typeof v[key] !== "number" || !bookingPrice(v[key]).ok)) return { ok: false, field: key };
  }
  if (typeof v.holdHours !== "number" || !bookingHoldHours(v.holdHours).ok) return { ok: false, field: "holdHours" };
  if (typeof v.acceptsShortNotice !== "boolean") return { ok: false, field: "acceptsShortNotice" };
  for (const key of ["policyAr", "policyEn"] as const) if (!bookingPolicy(v[key])) return { ok: false, field: key };
  const optional = (key: "instapayAddress" | "vodafoneCashNumber") => v[key] === null || (typeof v[key] === "string" && (v[key] as string).trim() === "");
  if (v.instapayAddress !== null && typeof v.instapayAddress !== "string") return { ok: false, field: "instapayAddress" };
  if (typeof v.instapayAddress === "string" && /\p{Default_Ignorable_Code_Point}/u.test(v.instapayAddress)) return { ok: false, field: "instapayAddress" };
  if (v.vodafoneCashNumber !== null && typeof v.vodafoneCashNumber !== "string") return { ok: false, field: "vodafoneCashNumber" };
  const instapayAddress = optional("instapayAddress") ? null : instapay(v.instapayAddress as string);
  if (!optional("instapayAddress") && !instapayAddress) return { ok: false, field: "instapayAddress" };
  const vodafoneCashNumber = optional("vodafoneCashNumber") ? null : normaliseMobile(v.vodafoneCashNumber as string);
  if (!optional("vodafoneCashNumber") && !vodafoneCashNumber) return { ok: false, field: "vodafoneCashNumber" };
  return { ok: true, value: {
    priceIndividualMinor: v.priceIndividualMinor as number | null, priceCoupleMinor: v.priceCoupleMinor as number | null,
    holdHours: v.holdHours, acceptsShortNotice: v.acceptsShortNotice,
    policyAr: (v.policyAr as string | null)?.trim() ? v.policyAr as string : null,
    policyEn: (v.policyEn as string | null)?.trim() ? v.policyEn as string : null,
    instapayAddress, vodafoneCashNumber,
  } };
}
export type PaymentInstructions = { schemaVersion: 1; methods: ({ type: "instapay"; destination: string } | { type: "vodafone_cash"; destination: string })[] };
export function paymentInstructions(settings: Pick<SettingsValues, "instapayAddress" | "vodafoneCashNumber">): PaymentInstructions | null {
  const methods: PaymentInstructions["methods"] = [];
  if (typeof settings.instapayAddress === "string") {
    const address = instapay(settings.instapayAddress);
    if (address) methods.push({ type: "instapay", destination: address });
  }
  if (typeof settings.vodafoneCashNumber === "string") {
    const mobile = normaliseMobile(settings.vodafoneCashNumber);
    if (mobile) methods.push({ type: "vodafone_cash", destination: mobile });
  }
  return methods.length ? { schemaVersion: 1, methods } : null;
}
export function bookingReady(settings: SettingsValues): boolean {
  const valid = validateBookingSettings(settingsValues(settings));
  return valid.ok && bookingSettings(valid.value).ok && !!(valid.value.policyAr || valid.value.policyEn) && !!paymentInstructions(valid.value);
}
/** Explicit allowlist for storage rows; never publish payment destinations via a public DTO. */
export function settingsValues(row: SettingsValues): SettingsValues {
  return Object.fromEntries(settingsKeys.map(key => [key, row[key]])) as SettingsValues;
}
export function acceptanceSettingsChanged(a: SettingsValues, b: SettingsValues): boolean {
  return (["priceIndividualMinor", "priceCoupleMinor", "policyAr", "policyEn", "holdHours", "acceptsShortNotice"] as const).some(key => a[key] !== b[key]);
}
export type SettingsFormValues = Omit<SettingsValues, "priceIndividualMinor" | "priceCoupleMinor" | "holdHours"> & { priceIndividualMinor: string; priceCoupleMinor: string; holdHours: string };
/** Whole EGP form fields become integer piastres here, without float rounding or blank-as-zero. */
export function settingsFromForm(form: SettingsFormValues): SettingsValidation {
  const integer = (value: string) => {
    const digits = toWesternDigits(value).trim();
    return /^\d+$/.test(digits) ? Number(digits) : NaN;
  };
  return validateBookingSettings({ ...form,
    priceIndividualMinor: form.priceIndividualMinor.trim() === "" ? null : integer(form.priceIndividualMinor) * 100,
    priceCoupleMinor: form.priceCoupleMinor.trim() === "" ? null : integer(form.priceCoupleMinor) * 100,
    holdHours: integer(form.holdHours),
  });
}
