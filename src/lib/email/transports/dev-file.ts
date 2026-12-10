import { mkdir, writeFile } from "node:fs/promises";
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
  const folder = resolve(process.cwd(), dir);
  await mkdir(folder, { recursive: true });
  const createdAt = new Date();
  // The time first, so a plain sort by name is a sort by time. The random part keeps two messages in one millisecond apart.
  const name = `${createdAt.getTime()}-${randomBytes(4).toString("hex")}.json`;
  const record: DevMailRecord = { ...message, createdAt: createdAt.toISOString() };
  await writeFile(join(folder, name), JSON.stringify(record, null, 2), "utf8");
  return name;
}
