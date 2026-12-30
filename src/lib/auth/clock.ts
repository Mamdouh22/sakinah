/**
 * The only clock that rate limits and sessions use (research R-16). A test can move it forward so the
 * 15-minute pause and the 12-hour idle end can be checked without waiting.
 *
 * The offset is honoured ONLY when NODE_ENV is not "production". Production builds, including Vercel preview
 * builds (which also run with NODE_ENV=production), ignore it. NODE_ENV is read at each call on purpose.
 */
type ClockState = { offsetMs: number; fixedMs?: number | null };

// Kept on globalThis so a route handler and a server action share one offset in `next dev`.
const holder = globalThis as unknown as { __sakinahClock?: ClockState };
const state: ClockState = (holder.__sakinahClock ??= { offsetMs: 0 });

export function isProductionBuild(): boolean {
  return process.env.NODE_ENV === "production";
}

export function now(): Date {
  const real = Date.now();
  return new Date(isProductionBuild() ? real : state.fixedMs ?? real + state.offsetMs);
}

/** Sets the test offset. Does nothing in production. Returns whether it was applied. */
export function setTestOffset(offsetMs: number): boolean {
  if (isProductionBuild() || !Number.isFinite(offsetMs)) return false;
  state.offsetMs = offsetMs;
  state.fixedMs = null;
  return true;
}

export function getTestOffset(): number {
  return isProductionBuild() ? 0 : state.offsetMs;
}

/** Exact instants for the isolated DST runner; never honoured in production. */
export function setTestInstant(instant: Date): boolean {
  if (isProductionBuild() || !Number.isFinite(instant.getTime())) return false;
  state.fixedMs = instant.getTime();
  state.offsetMs = 0;
  return true;
}
