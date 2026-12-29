import { bookingHttpsUrl } from "@/lib/validation";
import { isProtectedState, type SlotState } from "@/lib/availability/slots";
import { evaluateEligibility, type EligibilityInput } from "./eligibility";
import { calculateReviewDeadlines, type NoticeClass } from "./notice";
import { sameOffer, type BookingOffer } from "./terms";
import type { BookingSessionType } from "@/lib/validation";

export type BookingLike = {
  id: string;
  slotId: string;
  status: "awaiting" | "review" | "confirmed" | "rejected" | "expired" | "cancelled";
  version: number;
  noticeClass: NoticeClass;
  uploadCutoffAt: Date;
  standardReviewDeadlineAt: Date | null;
  sessionStartsAtSnapshot: Date;
  receiptUploadedAt: Date | null;
  reviewDueAt: Date | null;
  escalateAt: Date | null;
  sessionLink: string | null;
  priceMinor?: number;
  policySnapshot?: string;
  policyLanguage?: "ar" | "en";
  mandatoryFloorSnapshot?: string;
  termsRevision?: number;
  dataConsentSnapshot?: string;
  dataConsentVersion?: string;
  dataConsentLanguage?: "ar" | "en";
  holdHoursSnapshot?: number;
};
export type LifecycleSlot = { id: string; state: SlotState };
export type LifecycleEvent =
  | {
      type: "reserve";
      eligibility: EligibilityInput;
      offers: Readonly<Record<string, BookingOffer>>;
      acceptedOfferId: string;
      currentOffer: BookingOffer;
      sessionType: BookingSessionType;
      policyAccepted: boolean;
      dataProcessingConsent: boolean;
    }
  | { type: "receiptUpload"; now: Date }
  | { type: "rejectReceipt"; reasonValid: boolean }
  | { type: "confirmReceipt"; now: Date; sessionLink: string }
  | { type: "expire"; now: Date }
  | { type: "reviewDeadline"; now: Date }
  | { type: "cancel"; policyAllowsCancellation: boolean }
  | { type: "availabilityChange" | "billingBlock" };
export type LifecycleInput = {
  booking: BookingLike | null;
  slot: LifecycleSlot;
  activeOwnerBookingId: string | null;
  expectedVersion: number | null;
  actor: "client" | "professional" | "scheduler" | "availability" | "billing" | "none";
  authorised: boolean;
  event: LifecycleEvent;
};
export type LifecycleDecision =
  | { ok: true; bookingStatus: BookingLike["status"] | null; slotState: SlotState; bookingPatch: Partial<BookingLike>; escalationDue: boolean; reviewDue: boolean }
  | { ok: false; code: "booking.unavailable" | "booking.stale" | "booking.authority" | "booking.termsChanged" | "booking.policyRequired" | "booking.consentRequired" };

const refuse = (code: "booking.unavailable" | "booking.stale" | "booking.authority" | "booking.termsChanged" | "booking.policyRequired" | "booking.consentRequired"): LifecycleDecision => ({ ok: false, code });
const success = (bookingStatus: BookingLike["status"] | null, slotState: SlotState, bookingPatch: Partial<BookingLike> = {}, escalationDue = false, reviewDue = false): LifecycleDecision => ({
  ok: true, bookingStatus, slotState, bookingPatch, escalationDue, reviewDue,
});

/** Pure shared state machine. Persistence must apply the paired result under locks and compare-and-set. */
export function decideLifecycle(input: LifecycleInput): LifecycleDecision {
  const { booking, slot, event } = input;
  if ("now" in event && (!(event.now instanceof Date) || !Number.isFinite(event.now.getTime()))) return refuse("booking.unavailable");
  if (event.type === "reserve") {
    if (booking || slot.state !== "open" || input.activeOwnerBookingId !== null) return refuse("booking.unavailable");
    if (!input.authorised || input.actor !== "client") return refuse("booking.authority");
    const eligible = evaluateEligibility(event.eligibility);
    if (!eligible.ok || event.eligibility.slot.id !== slot.id) return refuse("booking.unavailable");
    const accepted = event.offers[event.acceptedOfferId];
    if (!accepted || !sameOffer(accepted, event.currentOffer) || accepted.sessionType !== event.sessionType) return refuse("booking.termsChanged");
    if (!event.policyAccepted) return refuse("booking.policyRequired");
    if (!event.dataProcessingConsent) return refuse("booking.consentRequired");
    return success("awaiting", "held");
  }

  if (!booking) return refuse("booking.unavailable");
  if (!input.authorised) return refuse("booking.authority");
  if (input.expectedVersion !== booking.version || input.activeOwnerBookingId !== booking.id || booking.slotId !== slot.id) return refuse("booking.stale");

  if (event.type === "receiptUpload") {
    if (input.actor !== "client" || (booking.status !== "awaiting" && booking.status !== "rejected") || slot.state !== "held") return refuse("booking.unavailable");
    const deadlines = calculateReviewDeadlines({
      noticeClass: booking.noticeClass,
      uploadCutoffAt: booking.uploadCutoffAt,
      standardReviewDeadlineAt: booking.standardReviewDeadlineAt,
      startsAt: booking.sessionStartsAtSnapshot,
    }, event.now);
    if (!deadlines.ok) return refuse("booking.unavailable");
    return success("review", "held", { receiptUploadedAt: new Date(event.now), reviewDueAt: deadlines.reviewDueAt, escalateAt: deadlines.escalateAt });
  }

  if (event.type === "rejectReceipt") {
    if (input.actor !== "professional" || booking.status !== "review" || slot.state !== "held" || !event.reasonValid) return refuse("booking.unavailable");
    return success("rejected", "held", { receiptUploadedAt: null, reviewDueAt: null, escalateAt: null });
  }

  if (event.type === "confirmReceipt") {
    if (input.actor !== "professional" || booking.status !== "review" || slot.state !== "held" ||
        event.now >= booking.sessionStartsAtSnapshot || !bookingHttpsUrl(event.sessionLink).ok) return refuse("booking.unavailable");
    return success("confirmed", "confirmed", { sessionLink: event.sessionLink });
  }

  if (event.type === "expire") {
    if (input.actor !== "scheduler" || (booking.status !== "awaiting" && booking.status !== "rejected") || slot.state !== "held" || event.now < booking.uploadCutoffAt) return refuse("booking.unavailable");
    return success("expired", "open");
  }

  if (event.type === "reviewDeadline") {
    if (input.actor !== "scheduler" || booking.status !== "review" || slot.state !== "held" || !booking.reviewDueAt || !booking.escalateAt) return refuse("booking.unavailable");
    return success("review", "held", {}, event.now >= booking.escalateAt, event.now >= booking.reviewDueAt);
  }

  if (event.type === "cancel") {
    if (!event.policyAllowsCancellation || (input.actor !== "client" && input.actor !== "professional") ||
        !["awaiting", "review", "rejected", "confirmed"].includes(booking.status)) return refuse("booking.unavailable");
    if (booking.status === "confirmed" && slot.state !== "confirmed") return refuse("booking.stale");
    if (booking.status !== "confirmed" && slot.state !== "held") return refuse("booking.stale");
    return success("cancelled", "open");
  }

  if (event.type === "availabilityChange" || event.type === "billingBlock") {
    // Held/confirmed availability is owned by a booking; billing/visibility cannot disturb confirmed entitlement.
    if (isProtectedState(slot.state)) return refuse("booking.unavailable");
    return success(booking.status, slot.state);
  }

  return refuse("booking.unavailable");
}
