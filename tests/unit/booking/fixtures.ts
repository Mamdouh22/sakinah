import { randomInt, randomUUID } from "node:crypto";
import type { BookingHarness } from "./harness";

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
