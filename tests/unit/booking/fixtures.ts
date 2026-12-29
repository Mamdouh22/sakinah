import { randomInt, randomUUID } from "node:crypto";
import type { BookingHarness } from "./harness";

/** Deterministic synthetic Egyptian mobile for a zero-based sequence number. */
export function syntheticMobile(sequence: number): string {
  if (!Number.isSafeInteger(sequence) || sequence < 0 || sequence > 99_999_999) {
    throw new RangeError("Synthetic mobile sequence is outside the supported range.");
  }
  return `+2010${String(sequence).padStart(8, "0")}`;
}

/** Synthetic account fixture whose auth identity and profile FK stay inside this harness's two run schemas. */
export async function createSyntheticProfessional(harness: BookingHarness): Promise<string> {
  const id = randomUUID();
  await harness.sql`insert into users (id, email, email_confirmed_at) values (${id}, ${`${id}@example.test`}, now())`;
  let tail = "";
  for (let i = 0; i < 8; i++) tail += randomInt(10).toString();
  await harness.sql`insert into profiles (id, full_name, email, mobile, role, preferred_language, terms_accepted_at)
    values (${id}, 'Synthetic Professional', ${`${id}@example.test`}, ${`+2010${tail}`}, 'professional', 'en', now())`;
  return id;
}
