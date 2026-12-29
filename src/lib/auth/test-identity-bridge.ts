/** Provider identity fields used by the guarded local auth.users stand-in. */
export type TestProviderIdentity = { id: string; email: string; createdAt: Date; emailConfirmedAt: Date | null };

export type TestIdentityCreateResult = { ok: true; identity: TestProviderIdentity } | { ok: false };

/**
 * Mirrors an identity only after hosted Auth created it. If the local FK row cannot be written, compensate by deleting
 * that exact provider ID; no email lookup or broad cleanup is allowed.
 */
export async function createTestIdentityBridge(
  createProviderIdentity: () => Promise<TestIdentityCreateResult>,
  insertLocalIdentity: (identity: TestProviderIdentity) => Promise<void>,
  compensateProviderIdentity: (id: string) => Promise<void>,
): Promise<TestIdentityCreateResult> {
  const created = await createProviderIdentity();
  if (!created.ok) return created;
  try {
    await insertLocalIdentity(created.identity);
    return created;
  } catch {
    try {
      await compensateProviderIdentity(created.identity.id);
    } catch {
      // The caller records the exact provider ID before the local write, so teardown can retry safely.
      return { ok: false };
    }
    return { ok: false };
  }
}

/** A local confirmation timestamp is written only from a successful provider response. */
export async function confirmTestIdentityBridge(
  confirmProviderIdentity: () => Promise<Date | null>,
  mirrorProviderConfirmation: (confirmedAt: Date) => Promise<void>,
): Promise<boolean> {
  const confirmedAt = await confirmProviderIdentity();
  if (!confirmedAt) return false;
  try {
    await mirrorProviderConfirmation(confirmedAt);
    return true;
  } catch {
    return false;
  }
}

/** Delete the local stand-in only after the hosted identity has been removed successfully. */
export async function deleteTestIdentityBridge(
  deleteProviderIdentity: () => Promise<boolean>,
  deleteLocalIdentity: () => Promise<void>,
): Promise<boolean> {
  if (!await deleteProviderIdentity()) return false;
  try {
    await deleteLocalIdentity();
    return true;
  } catch {
    return false;
  }
}
