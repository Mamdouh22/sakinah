/**
 * The verification badge is worked out from current state each time and never stored (FR-022a, FR-022b).
 *
 * Cites data-model.md `professional_accounts.suspended_at`, `professional_accounts.licence_revoked_at`,
 * `review_decisions.licence_check`, `application_versions.licence_number`.
 */
export type BadgeState = {
  /** The licence number of the approved version, or null when none was entered. */
  licenceNumber: string | null;
  /** The approving decision's licence check; null when no number was entered at review. */
  licenceCheck: boolean | null;
  suspendedAt: Date | null;
  licenceRevokedAt: Date | null;
};

export function hasVerificationBadge(state: BadgeState): boolean {
  const hasNumber = state.licenceNumber !== null && state.licenceNumber.trim() !== "";
  return hasNumber && state.licenceCheck === true && state.suspendedAt === null && state.licenceRevokedAt === null;
}
