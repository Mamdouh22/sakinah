import { describe, expect, it } from "vitest";
import { BUCKETS, CLEARED_BY_RESET, CLEARED_BY_SIGN_IN, RULES, check, record, strictest, type Bucket, type LimitState } from "@/lib/rate-limit/policy";
import { identifierKey, normaliseIdentifier, originKey, originPrefix } from "@/lib/rate-limit/keys";
import { minutesLeft, waitLabel } from "@/lib/rate-limit/wait";

const T0 = new Date("2026-12-10T10:00:00Z");
const at = (ms: number) => new Date(T0.getTime() + ms);
const MIN = 60_000;

/** Counts `n` events one second apart, starting at T0 (or after `startMs`). */
function repeat(bucket: Bucket, n: number, state: LimitState | null = null, startMs = 0, stepMs = 1000): LimitState | null {
  let s = state;
  for (let i = 0; i < n; i++) s = record(bucket, s, at(startMs + i * stepMs));
  return s;
}

describe("limits match the contract", () => {
  it("has the numbers of contracts/rate-limits-and-sessions.md", () => {
    expect(RULES.signin_identifier).toMatchObject({ limit: 5, windowMinutes: 15, block: 15 });
    expect(RULES.signin_origin).toMatchObject({ limit: 20, windowMinutes: 15, block: 15 });
    expect(RULES.signup_clash_origin).toMatchObject({ limit: 10, windowMinutes: 60, block: 60 });
    expect(RULES.signup_origin).toMatchObject({ limit: 30, windowMinutes: 60, block: 60 });
    expect(RULES.confirm_target).toMatchObject({ limit: 5, windowMinutes: 60, block: "windowEnd", minGapSeconds: 60 });
    expect(RULES.reset_identifier).toMatchObject({ limit: 5, windowMinutes: 60, block: "windowEnd", minGapSeconds: 60 });
    expect(RULES.reset_origin).toMatchObject({ limit: 20, windowMinutes: 60, block: 60 });
    // Slice 003, research R-11.
    expect(RULES.apply_origin).toMatchObject({ limit: 10, windowMinutes: 60, block: 60 });
    expect(RULES.apply_clash_origin).toMatchObject({ limit: 10, windowMinutes: 60, block: 60 });
    expect(RULES.upload_origin).toMatchObject({ limit: 40, windowMinutes: 60, block: 60 });
    expect(BUCKETS).toHaveLength(10);
  });
});

describe("boundaries for the plain buckets", () => {
  const plain: Bucket[] = ["signin_identifier", "signin_origin", "signup_clash_origin", "signup_origin", "reset_origin", "apply_origin", "apply_clash_origin", "upload_origin"];
  for (const bucket of plain) {
    const { limit, windowMinutes } = RULES[bucket];
    const block = RULES[bucket].block as number;

    it(`${bucket}: allowed up to ${limit - 1} events, blocked at ${limit}`, () => {
      const before = repeat(bucket, limit - 1);
      expect(check(bucket, before, at(limit * 1000)).allowed).toBe(true);
      const after = repeat(bucket, limit);
      expect(check(bucket, after, at(limit * 1000))).toEqual({ allowed: false, kind: "paused", retryInMinutes: block });
    });

    it(`${bucket}: the block ends exactly ${block} minutes after the limit was reached`, () => {
      const s = repeat(bucket, limit)!;
      const reachedAt = at((limit - 1) * 1000);
      expect(check(bucket, s, new Date(reachedAt.getTime() + block * MIN - 1)).allowed).toBe(false);
      expect(check(bucket, s, new Date(reachedAt.getTime() + block * MIN)).allowed).toBe(true);
    });

    it(`${bucket}: events during the block are not counted and do not extend it`, () => {
      const s = repeat(bucket, limit)!;
      const during = record(bucket, s, at(5 * MIN));
      expect(during).toBe(s);
      expect(during.failures).toBe(limit);
      expect(during.blockedUntil).toEqual(s.blockedUntil);
    });

    it(`${bucket}: the window restarts at the first event after it ended`, () => {
      const s = repeat(bucket, limit - 1)!;
      const later = record(bucket, s, at(windowMinutes * MIN)); // exactly at the window end: a new window
      expect(later.failures).toBe(1);
      expect(later.windowStartedAt).toEqual(at(windowMinutes * MIN));
      const justBefore = record(bucket, s, at(windowMinutes * MIN - 1));
      expect(justBefore.failures).toBe(limit);
    });
  }

  it("signin_identifier: the 15 minute block shows a wait of 15 minutes, then fewer as time passes", () => {
    const s = repeat("signin_identifier", 5)!;
    const start = at(4000);
    expect(check("signin_identifier", s, start)).toEqual({ allowed: false, kind: "paused", retryInMinutes: 15 });
    expect(check("signin_identifier", s, new Date(start.getTime() + 10 * MIN + 1))).toEqual({ allowed: false, kind: "paused", retryInMinutes: 5 });
    expect(check("signin_identifier", s, new Date(start.getTime() + 14 * MIN + 30_000))).toEqual({ allowed: false, kind: "paused", retryInMinutes: 1 });
  });

  it("signup buckets that block for 60 minutes show one hour", () => {
    const s = repeat("signup_origin", 30)!;
    const d = check("signup_origin", s, at(30_000));
    expect(d).toEqual({ allowed: false, kind: "paused", retryInMinutes: 60 });
    expect(d.allowed === false && d.kind === "paused" && waitLabel(d.retryInMinutes)).toEqual({ key: "waitHour" });
  });
});

describe("buckets with a minimum gap (confirmation and reset)", () => {
  for (const bucket of ["confirm_target", "reset_identifier"] as const) {
    it(`${bucket}: a second event inside 60 seconds is a cooldown, after 60 seconds it is allowed`, () => {
      const s = record(bucket, null, T0);
      expect(check(bucket, s, at(10_000))).toEqual({ allowed: false, kind: "cooldown", retryInSeconds: 50 });
      expect(check(bucket, s, at(59_999)).allowed).toBe(false);
      expect(check(bucket, s, at(60_000)).allowed).toBe(true);
    });

    it(`${bucket}: the fifth event blocks until the hour ends, then everything is allowed again`, () => {
      let s: LimitState | null = null;
      for (let i = 0; i < 5; i++) s = record(bucket, s, at(i * 61_000));
      const afterFifth = at(4 * 61_000 + 1000);
      const d = check(bucket, s, afterFifth);
      expect(d.allowed).toBe(false);
      expect(d.allowed === false && d.kind).toBe("paused");
      // The window started at the first event, so the block ends one hour after it.
      expect(check(bucket, s, at(60 * MIN - 1)).allowed).toBe(false);
      expect(check(bucket, s, at(60 * MIN)).allowed).toBe(true);
      expect(record(bucket, s, at(60 * MIN)).failures).toBe(1);
    });

    it(`${bucket}: events during a cooldown are not counted`, () => {
      const s = record(bucket, null, T0);
      expect(record(bucket, s, at(5000))).toBe(s);
    });
  }
});

describe("an unknown identifier gets exactly the same decisions as a known one", () => {
  it("the policy sees only the bucket, the state and the time", () => {
    // Two different keys (one for a real account, one for a made-up address) driven by the same events.
    const known = identifierKey("secret", "real@example.com");
    const unknown = identifierKey("secret", "nobody@example.com");
    expect(known).not.toBe(unknown);
    const run = () => {
      let s: LimitState | null = null;
      const log: unknown[] = [];
      for (let i = 0; i < 8; i++) {
        log.push(check("signin_identifier", s, at(i * 1000)));
        s = record("signin_identifier", s, at(i * 1000));
      }
      return log;
    };
    expect(run()).toEqual(run());
    expect(check.length).toBe(3); // (bucket, state, now): no account argument exists
    expect(record.length).toBe(3);
  });
});

describe("strictest", () => {
  it("returns the longest wait", () => {
    expect(strictest([{ allowed: true }]).allowed).toBe(true);
    const a = { allowed: false, kind: "paused", retryInMinutes: 5 } as const;
    const b = { allowed: false, kind: "paused", retryInMinutes: 15 } as const;
    const c = { allowed: false, kind: "cooldown", retryInSeconds: 30 } as const;
    expect(strictest([a, b, c])).toBe(b);
    expect(strictest([c, a])).toBe(a);
  });
});

describe("clearing", () => {
  it("a sign-in clears the identifier counter only; a completed reset also clears the reset counter", () => {
    expect(CLEARED_BY_SIGN_IN).toEqual(["signin_identifier"]);
    expect(CLEARED_BY_RESET).toEqual(["signin_identifier", "reset_identifier"]);
    expect(CLEARED_BY_SIGN_IN).not.toContain("signin_origin");
    expect(CLEARED_BY_RESET).not.toContain("signin_origin");
  });
});

describe("wait wording (rule 6)", () => {
  it("rounds up to whole minutes and shows 60 as one hour", () => {
    expect(waitLabel(60)).toEqual({ key: "waitHour" });
    expect(waitLabel(59)).toEqual({ key: "waitMinutes", minutes: 59 });
    expect(waitLabel(14.2)).toEqual({ key: "waitMinutes", minutes: 15 });
    expect(waitLabel(0)).toEqual({ key: "waitMinutes", minutes: 1 });
    expect(minutesLeft(at(61_000), T0)).toBe(2);
    expect(minutesLeft(at(1), T0)).toBe(1);
  });
});

describe("keys", () => {
  it("are identical for every written form of one mobile number", () => {
    const forms = ["01012345678", "+201012345678", "٠١٠١٢٣٤٥٦٧٨", "010 1234 5678", "۰۱۰۱۲۳۴۵۶۷۸", "+٢٠١٠١٢٣٤٥٦٧٨"];
    const keys = new Set(forms.map((f) => identifierKey("s3cret", f)));
    expect(keys.size).toBe(1);
    expect(normaliseIdentifier("01012345678")).toBe("+201012345678");
  });

  it("are identical for an email in any letter case and with surrounding spaces", () => {
    expect(identifierKey("s", " Name@Example.COM ")).toBe(identifierKey("s", "name@example.com"));
  });

  it("depend on the secret and keep identifiers and origins apart", () => {
    expect(identifierKey("a", "x@example.com")).not.toBe(identifierKey("b", "x@example.com"));
    expect(identifierKey("a", "1.2.3.4")).not.toBe(originKey("a", "1.2.3.4"));
    expect(identifierKey("a", "x@example.com")).toMatch(/^[0-9a-f]{64}$/);
  });

  it("hold nothing readable", () => {
    const key = identifierKey("secret", "someone@example.com");
    expect(key).not.toContain("someone");
    expect(originKey("secret", "203.0.113.9")).not.toContain("203");
  });

  it("reduce an IPv6 address to its /64 prefix", () => {
    const a = originKey("s", "2001:db8:abcd:12:1:2:3:4");
    const b = originKey("s", "2001:0db8:abcd:0012:ffff:eeee:dddd:cccc");
    const c = originKey("s", "2001:db8:abcd:13::1");
    expect(a).toBe(b);
    expect(a).not.toBe(c);
    expect(originPrefix("2001:db8::1")).toBe("2001:0db8:0000:0000::/64");
    expect(originPrefix("::1")).toBe("0000:0000:0000:0000::/64");
    expect(originPrefix("[2001:db8:1:2:3:4:5:6]")).toBe("2001:0db8:0001:0002::/64");
    expect(originPrefix("fe80::1%eth0")).toBe("fe80:0000:0000:0000::/64");
  });

  it("keep an IPv4 address whole, and read an IPv4-mapped IPv6 address as IPv4", () => {
    expect(originPrefix("203.0.113.9")).toBe("203.0.113.9");
    expect(originPrefix("::ffff:203.0.113.9")).toBe("203.0.113.9");
    expect(originKey("s", "203.0.113.9")).not.toBe(originKey("s", "203.0.113.10"));
  });

  it("give one fixed key to a missing or unreadable address", () => {
    expect(originPrefix("")).toBe("unknown");
    expect(originPrefix("not an address")).toBe("unknown");
  });
});
