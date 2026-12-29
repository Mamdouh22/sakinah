import type { Result } from "../codes";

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
