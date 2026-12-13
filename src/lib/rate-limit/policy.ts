import { minutesLeft } from "./wait";

/**
 * Rate-limit rules (contracts/rate-limits-and-sessions.md). Pure: the clock is passed in (callers pass `now()` from
 * src/lib/auth/clock.ts), and nothing here knows whether an account exists, so an unknown identifier follows
 * exactly the same path as a known one.
 */
export const BUCKETS = [
  "signin_identifier",
  "signin_origin",
  "signup_clash_origin",
  "signup_origin",
  "confirm_target",
  "reset_identifier",
  "reset_origin",
  // Slice 003 (research R-11): the professional application form.
  "apply_origin",
  "apply_clash_origin",
  "upload_origin",
] as const;

export type Bucket = (typeof BUCKETS)[number];

type Rule = {
  /** Events allowed in one window. Reaching this number starts the block. */
  limit: number;
  windowMinutes: number;
  /** Block length in minutes, or "windowEnd" to block until the window ends. */
  block: number | "windowEnd";
  /** Seconds that must pass between two events (the "1 per 60 s" rows). */
  minGapSeconds?: number;
};

export const RULES: Record<Bucket, Rule> = {
  signin_identifier: { limit: 5, windowMinutes: 15, block: 15 },
  signin_origin: { limit: 20, windowMinutes: 15, block: 15 },
  signup_clash_origin: { limit: 10, windowMinutes: 60, block: 60 },
  signup_origin: { limit: 30, windowMinutes: 60, block: 60 },
  confirm_target: { limit: 5, windowMinutes: 60, block: "windowEnd", minGapSeconds: 60 },
  reset_identifier: { limit: 5, windowMinutes: 60, block: "windowEnd", minGapSeconds: 60 },
  reset_origin: { limit: 20, windowMinutes: 60, block: 60 },
  apply_origin: { limit: 10, windowMinutes: 60, block: 60 },
  apply_clash_origin: { limit: 10, windowMinutes: 60, block: 60 },
  upload_origin: { limit: 40, windowMinutes: 60, block: 60 },
};

/** What is stored in `rate_limits` for one (bucket, key): failures, window start, blocked-until. */
export type LimitState = {
  failures: number;
  windowStartedAt: Date;
  blockedUntil: Date | null;
};

export type Decision =
  | { allowed: true }
  | { allowed: false; kind: "paused"; retryInMinutes: number }
  | { allowed: false; kind: "cooldown"; retryInSeconds: number };

const MINUTE = 60_000;

function blockedNow(state: LimitState | null, now: Date): state is LimitState & { blockedUntil: Date } {
  return state !== null && state.blockedUntil !== null && state.blockedUntil.getTime() > now.getTime();
}

/**
 * Rule 1: the check runs first. A block lasts until `blockedUntil`, and ends exactly at that moment.
 * A short block set only by the minimum gap is a cooldown; every other block is a pause with a wait in whole minutes.
 */
export function check(bucket: Bucket, state: LimitState | null, now: Date): Decision {
  if (!blockedNow(state, now)) return { allowed: true };
  const rule = RULES[bucket];
  if (rule.minGapSeconds !== undefined && state.failures < rule.limit) {
    return { allowed: false, kind: "cooldown", retryInSeconds: Math.max(1, Math.ceil((state.blockedUntil.getTime() - now.getTime()) / 1000)) };
  }
  return { allowed: false, kind: "paused", retryInMinutes: minutesLeft(state.blockedUntil, now) };
}

/**
 * Counts one event and returns the state to store. During a block nothing is counted and nothing is extended (rule 1).
 * A new window starts at the first event after the old window ended. Reaching the limit sets the block.
 */
export function record(bucket: Bucket, state: LimitState | null, now: Date): LimitState {
  if (blockedNow(state, now)) return state;
  const rule = RULES[bucket];
  const windowMs = rule.windowMinutes * MINUTE;
  const fresh = state === null || now.getTime() >= state.windowStartedAt.getTime() + windowMs;
  const windowStartedAt = fresh ? now : state.windowStartedAt;
  const failures = (fresh ? 0 : state.failures) + 1;

  let blockedUntil: Date | null = null;
  if (failures >= rule.limit) {
    blockedUntil = rule.block === "windowEnd" ? new Date(windowStartedAt.getTime() + windowMs) : new Date(now.getTime() + rule.block * MINUTE);
  } else if (rule.minGapSeconds !== undefined) {
    blockedUntil = new Date(now.getTime() + rule.minGapSeconds * 1000);
  }
  return { failures, windowStartedAt, blockedUntil };
}

/** The decision to show when several buckets apply to one request: the longest wait wins. */
export function strictest(decisions: Decision[]): Decision {
  let worst: Decision = { allowed: true };
  const wait = (d: Decision) => (d.allowed ? 0 : d.kind === "paused" ? d.retryInMinutes * 60 : d.retryInSeconds);
  for (const d of decisions) if (wait(d) > wait(worst)) worst = d;
  return worst;
}

/** Counters cleared by a successful sign-in, and by a completed reset (for both keys of the account). */
export const CLEARED_BY_SIGN_IN: readonly Bucket[] = ["signin_identifier"];
export const CLEARED_BY_RESET: readonly Bucket[] = ["signin_identifier", "reset_identifier"];
