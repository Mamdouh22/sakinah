import { canShowAvailabilityToClients } from "@/lib/availability/visibility";
import { isSlotHidden } from "@/lib/availability/closures";
import { isProtectedState, rangesOverlap, slotEnd, type SlotLike } from "@/lib/availability/slots";
import type { Role } from "@/lib/auth/roles";
import type { ClosureInput } from "@/lib/availability/closures";
import { classifyNotice, type NoticeClass } from "./notice";

export type EligibilitySlot = SlotLike & { id: string; professionalId: string };
export type EligibilityInput = {
  professional: { id: string; role: Role; acceptsShortNotice: boolean };
  slot: EligibilitySlot;
  now: Date;
  weekdaysOff: readonly number[];
  closures: readonly ClosureInput[];
  otherSlots: readonly EligibilitySlot[];
};
export type EligibilityResult = { ok: true; noticeClass: NoticeClass } | { ok: false; code: "booking.unavailable" };

/** Public eligibility and reservation share the same visibility, closure, protection, overlap and notice authorities. */
export function evaluateEligibility(input: EligibilityInput): EligibilityResult {
  const { professional, slot, now } = input;
  if (!canShowAvailabilityToClients(professional) || slot.professionalId !== professional.id || slot.state !== "open") {
    return { ok: false, code: "booking.unavailable" };
  }
  if (isSlotHidden(slot, input.weekdaysOff, input.closures)) return { ok: false, code: "booking.unavailable" };
  if (input.otherSlots.some((other) =>
    other.id !== slot.id && other.professionalId === professional.id &&
    rangesOverlap(slot.startsAt, slotEnd(slot), other.startsAt, slotEnd(other)))) {
    return { ok: false, code: "booking.unavailable" };
  }
  const noticeClass = classifyNotice(now, slot.startsAt, professional.acceptsShortNotice);
  return noticeClass === "not_bookable"
    ? { ok: false, code: "booking.unavailable" }
    : { ok: true, noticeClass };
}
