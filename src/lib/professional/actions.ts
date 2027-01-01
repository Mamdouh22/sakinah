"use server";
import { getCurrentAccount } from "@/lib/auth/guards";
import { db } from "@/lib/db/client";
import { readProfile, saveProfile, type ProfileResult } from "./repo";
import { readSettings, saveSettings, type SettingsResult } from "./settings";

export async function readOwnSettings(): Promise<SettingsResult> {
  const actor = await getCurrentAccount();
  if (!actor || actor.role !== "professional") return { ok: false, error: "forbidden" };
  return readSettings(db(), actor.id, actor.id);
}
export async function saveOwnSettings(version: unknown, input: unknown): Promise<SettingsResult> {
  const actor = await getCurrentAccount();
  if (!actor || actor.role !== "professional") return { ok: false, error: "forbidden" };
  return saveSettings(db(), actor.id, actor.id, version, input);
}

export async function readOwnProfile(): Promise<ProfileResult> {
  const actor = await getCurrentAccount();
  if (!actor || actor.role !== "professional") return { ok: false, error: "forbidden" };
  return readProfile(db(), actor.id, actor.id);
}
export async function saveOwnProfile(version: unknown, input: unknown): Promise<ProfileResult> {
  const actor = await getCurrentAccount();
  if (!actor || actor.role !== "professional") return { ok: false, error: "forbidden" };
  return saveProfile(db(), actor.id, actor.id, version, input);
}
