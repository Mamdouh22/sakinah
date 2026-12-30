import { afterEach, describe, expect, it, vi } from "vitest";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { createAppDb } from "@/lib/db/postgres-js";
import { getTableColumns, isTable, type Table } from "drizzle-orm";
import * as schema from "@/lib/db/schema";
import { PgTimestamp } from "drizzle-orm/pg-core";

const instant = new Date("2027-01-11T16:00:00.123Z");
const wire = "2027-01-11 18:00:00.123+02";
const clients: ReturnType<typeof postgres>[] = [];
const sockets: ReturnType<typeof vi.fn>[] = [];
function offlineClient() {
  // The real installed driver/adapter, with a socket trap: these tests cannot open a connection.
  const socket = vi.fn(() => { throw new Error("Offline codec test attempted a connection"); });
  const client = postgres("postgres://offline:offline@127.0.0.1:1/offline", { socket });
  clients.push(client);
  sockets.push(socket);
  return client;
}
afterEach(async () => {
  await Promise.all(clients.splice(0).map((client) => client.end({ timeout: 0 })));
  for (const socket of sockets.splice(0)) expect(socket).not.toHaveBeenCalled();
});

describe("Stage 2B offline postgres-js codec boundary", () => {
  it("reproduces installed Drizzle mutating the same client's timestamp and JSONB codecs without SQL", () => {
    const client = offlineClient();
    const parsers = client.options.parsers, serializers = client.options.serializers;
    expect(parsers[1184](wire)).toEqual(instant);
    expect(serializers[1184](instant)).toBe(instant.toISOString());
    expect(serializers[3802]({ synthetic: true })).toBe('{"synthetic":true}');
    drizzle(client);
    expect(client.options.parsers).toBe(parsers);
    expect(client.options.serializers).toBe(serializers);
    expect(parsers[1184](wire)).toBe(wire);
    expect(serializers[1184](instant)).toBe(instant);
    expect(() => Buffer.byteLength(serializers[1184](instant) as string)).toThrow(TypeError);
    expect(serializers[3802]({ synthetic: true })).toEqual({ synthetic: true });
  });

  it("keeps raw timestamptz Date bindings and reads stable before/after ORM initialisation and repeated reuse", () => {
    const client = offlineClient();
    const parse = client.options.parsers[1184], serialize = client.options.serializers[1184];
    const db = createAppDb(client);
    expect(createAppDb(client)).toBe(db);
    expect(client.options.parsers[1184]).toBe(parse);
    expect(client.options.serializers[1184]).toBe(serialize);
    const encoded = serialize(instant);
    expect(encoded).toBe("2027-01-11T16:00:00.123Z");
    expect(() => Buffer.byteLength(encoded as string)).not.toThrow();
    expect(serialize(encoded)).toBe(encoded); // Drizzle emits ISO text from the injected Date.
    expect(parse(wire)).toEqual(instant);
    expect(schema.bookings.createdAt.mapFromDriverValue(parse(wire))).toEqual(instant);
    expect(schema.bookings.createdAt.mapToDriverValue(instant)).toBe(encoded);
  });

  it("preserves UTC instants across both Cairo DST offsets and leaves date-only values as calendar strings", () => {
    const client = offlineClient();
    createAppDb(client);
    for (const value of ["2027-04-30 12:00:00.123+03", "2027-10-29 12:00:00.123+02"]) {
      const date = client.options.parsers[1184](value);
      expect(date).toBeInstanceOf(Date);
      expect(client.options.serializers[1184](date)).toBe(new Date(value).toISOString());
    }
    expect(client.options.parsers[1082]("2027-01-12")).toBe("2027-01-12");
    expect(schema.availabilityClosures.cairoDate.mapFromDriverValue("2027-01-12")).toBe("2027-01-12");
    const tables: unknown[] = Object.values(schema);
    const timestamps = tables.filter((value): value is Table => isTable(value)).flatMap((table) => Object.values(getTableColumns(table))).filter((column) => column instanceof PgTimestamp);
    expect(timestamps.length).toBeGreaterThan(30);
    expect(timestamps.every((column) => column.withTimezone)).toBe(true);
  });

  it("supports raw structured JSONB helpers and pre-encoded ORM offers without double encoding", () => {
    const client = offlineClient();
    createAppDb(client);
    const offer = { version: "DRAFT-1", priceMinor: 50000 };
    const rawParameter = client.json(offer) as unknown as { value: unknown; type: number };
    expect(rawParameter.type).toBe(3802);
    expect(client.options.serializers[3802](rawParameter.value)).toBe(JSON.stringify(offer));
    const encoded = schema.bookingAttempts.offers.mapToDriverValue(offer);
    expect(client.options.serializers[3802](encoded)).toBe(JSON.stringify(offer));
    expect(client.options.serializers[114]([offer])).toBe(JSON.stringify([offer]));
    expect(client.options.parsers[3802](JSON.stringify(offer))).toEqual(offer);
  });

  it("initialises independently observed race clients without sharing or replacing their transports", () => {
    const first = offlineClient(), second = offlineClient();
    const firstUnsafe = first.unsafe, firstBegin = first.begin;
    const secondParser = second.options.parsers[1184], secondSerializer = second.options.serializers[1184];
    const one = createAppDb(first);
    expect(second.options.parsers[1184]).toBe(secondParser);
    expect(second.options.serializers[1184]).toBe(secondSerializer);
    const two = createAppDb(second);
    expect(one).not.toBe(two);
    expect(first.unsafe).toBe(firstUnsafe);
    expect(first.begin).toBe(firstBegin);
    for (const client of [first, second]) {
      expect(client.options.serializers[1184](instant)).toBe(instant.toISOString());
      expect(client.options.parsers[1184](wire)).toEqual(instant);
    }
  });

  it("repairs the same codec tables through the guarded client's options forwarding without invoking SQL", () => {
    const client = offlineClient();
    const invoked = vi.fn();
    const guarded = new Proxy(client, {
      apply() { invoked(); throw new Error("Unexpected SQL"); },
      get(target, key, receiver) { return Reflect.get(target, key, receiver); },
    });
    expect(guarded.options).toBe(client.options);
    createAppDb(guarded);
    expect(client.options.serializers[1184](instant)).toBe(instant.toISOString());
    expect(client.options.parsers[1184](wire)).toEqual(instant);
    expect(invoked).not.toHaveBeenCalled();
  });
});
