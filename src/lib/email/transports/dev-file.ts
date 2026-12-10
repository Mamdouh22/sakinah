import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { join, resolve } from "node:path";
import type { EmailMessage } from "../types";

/** Where development and preview messages are written. The folder is ignored by git. */
export const DEV_MAIL_DIR = ".dev-mail";

export type DevMailRecord = EmailMessage & { createdAt: string };

/**
 * Writes the message to a file, so the owner can read it in the browser and the Chrome tests can find the link
 * (research R-11). No domain, no inbox, nothing leaves the computer. Returns the file name.
 */
export async function sendToDevFile(message: EmailMessage, dir: string = DEV_MAIL_DIR): Promise<string> {
  const folder = resolve(/*turbopackIgnore: true*/ process.cwd(), dir);
  await mkdir(folder, { recursive: true });
  const createdAt = new Date();
  // The time first, so a plain sort by name is a sort by time. The random part keeps two messages in one millisecond apart.
  const name = `${createdAt.getTime()}-${randomBytes(4).toString("hex")}.json`;
  const record: DevMailRecord = { ...message, createdAt: createdAt.toISOString() };
  await writeFile(join(folder, name), JSON.stringify(record, null, 2), "utf8");
  return name;
}

/** All stored messages, newest first. Development and preview only (the mailbox page and route check that before calling). */
export async function readDevMail(dir: string = DEV_MAIL_DIR): Promise<DevMailRecord[]> {
  const folder = resolve(/*turbopackIgnore: true*/ process.cwd(), dir);
  let names: string[];
  try {
    names = (await readdir(folder)).filter((name) => name.endsWith(".json")).sort().reverse();
  } catch {
    return [];
  }
  const records: DevMailRecord[] = [];
  for (const name of names) {
    try {
      records.push(JSON.parse(await readFile(join(folder, name), "utf8")) as DevMailRecord);
    } catch {
      // A half-written file: skip it.
    }
  }
  return records;
}

/** The newest message sent to the address (compared without letter case), or null. */
export async function latestDevMailFor(to: string, dir: string = DEV_MAIL_DIR): Promise<DevMailRecord | null> {
  const wanted = to.trim().toLowerCase();
  const all = await readDevMail(dir);
  return all.find((m) => m.to.trim().toLowerCase() === wanted) ?? null;
}
