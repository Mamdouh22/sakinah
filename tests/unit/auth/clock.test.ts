import { afterEach, describe, expect, it, vi } from "vitest";
import { getTestOffset, now, setTestInstant, setTestOffset } from "@/lib/auth/clock";
import { GET, POST } from "@/app/api/dev/clock/route";

const post = (body: unknown) => POST(new Request("http://localhost/api/dev/clock", { method: "POST", body: JSON.stringify(body) }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
  setTestOffset(0);
});

describe("now() in development", () => {
  it("Stage 5 freezes an exact UTC instant without drift and resets to the live clock", () => {
    vi.stubEnv("NODE_ENV", "test"); vi.useFakeTimers(); vi.setSystemTime(new Date("2026-12-30T12:00:00Z"));
    expect(setTestInstant(new Date("2026-04-23T16:00:00Z"))).toBe(true);
    vi.advanceTimersByTime(5000);
    expect(now().toISOString()).toBe("2026-04-23T16:00:00.000Z");
    expect(setTestInstant(new Date(NaN))).toBe(false);
    setTestOffset(0); expect(now().toISOString()).toBe("2026-12-30T12:00:05.000Z");
    vi.stubEnv("NODE_ENV", "production"); expect(setTestInstant(new Date("2026-04-23T16:00:00Z"))).toBe(false);
  });
  it("Stage 5 exact-freeze route requires the isolated run and rejects zone-less DTOs", async () => {
    vi.stubEnv("NODE_ENV", "test"); vi.stubEnv("SAKINAH_TEST_MODE", "");
    expect((await post({ instant: "2026-04-23T16:00:00Z" })).status).toBe(404);
    const id = "0123456789abcdef";
    for (const [name,value] of Object.entries({ SAKINAH_TEST_MODE:"1", SAKINAH_TEST_PREFLIGHT_PASSED:"1", SAKINAH_TEST_RUN_ID:id, SAKINAH_TEST_APP_SCHEMA:`sakinah_app_${id}`, SAKINAH_TEST_AUTH_SCHEMA:`sakinah_auth_${id}` })) vi.stubEnv(name,value);
    expect((await post({ instant: "2026-04-23T16:00:00" })).status).toBe(400);
    expect((await (await post({ instant: "2026-04-23T16:00:00Z" })).json()).now).toBe("2026-04-23T16:00:00.000Z");
    await post({ reset:true }); expect(Math.abs(now().getTime()-Date.now())).toBeLessThan(100);
    vi.stubEnv("NODE_ENV", "production"); expect((await post({ instant: "2026-04-23T16:00:00Z" })).status).toBe(404);
  });
  it("moves with the test offset", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-10T10:00:00Z"));
    expect(now().toISOString()).toBe("2026-12-10T10:00:00.000Z");
    expect(setTestOffset(16 * 60_000)).toBe(true);
    expect(now().toISOString()).toBe("2026-12-10T10:16:00.000Z");
    setTestOffset(0);
    expect(now().toISOString()).toBe("2026-12-10T10:00:00.000Z");
  });

  it("refuses an offset that is not a number", () => {
    vi.stubEnv("NODE_ENV", "development");
    expect(setTestOffset(Number.NaN)).toBe(false);
    expect(getTestOffset()).toBe(0);
  });

  it("the route sets, advances and clears the offset", async () => {
    vi.stubEnv("NODE_ENV", "test");
    expect(((await (await post({ offsetMinutes: 30 })).json()) as { offsetMinutes: number }).offsetMinutes).toBe(30);
    expect(((await (await post({ advanceMinutes: 15 })).json()) as { offsetMinutes: number }).offsetMinutes).toBe(45);
    expect(getTestOffset()).toBe(45 * 60_000);
    expect(((await (await post({ reset: true })).json()) as { offsetMinutes: number }).offsetMinutes).toBe(0);
  });

  it("the route answers 400 to a body it does not understand", async () => {
    vi.stubEnv("NODE_ENV", "test");
    expect((await post({ nothing: true })).status).toBe(400);
    expect((await POST(new Request("http://localhost/api/dev/clock", { method: "POST", body: "not json" }))).status).toBe(400);
  });
});

describe("now() in a production build", () => {
  it("ignores an offset that was set before", () => {
    vi.stubEnv("NODE_ENV", "development");
    setTestOffset(60 * 60_000);
    vi.stubEnv("NODE_ENV", "production");
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-10T10:00:00Z"));
    expect(now().toISOString()).toBe("2026-12-10T10:00:00.000Z");
    expect(getTestOffset()).toBe(0);
  });

  it("does not accept a new offset", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(setTestOffset(60 * 60_000)).toBe(false);
    vi.stubEnv("NODE_ENV", "development");
    expect(getTestOffset()).toBe(0);
  });

  it("the route handler returns not found and changes nothing", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const response = await post({ offsetMinutes: 30 });
    expect(response.status).toBe(404);
    expect((await GET()).status).toBe(404);
    vi.stubEnv("NODE_ENV", "development");
    expect(getTestOffset()).toBe(0);
  });
});
