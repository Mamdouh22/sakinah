import "server-only";
import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { db } from "@/lib/db/client";
import { profiles } from "@/lib/db/schema";
import { landingPathFor } from "./landing";
import { serverClient } from "./supabase";

/**
 * Where a signed-in visitor belongs, or null when nobody is signed in. Used by sign-up (and later sign-in and
 * forgot-password) to send a signed-in visitor to their own area (FR-030a). It asks Supabase to verify the login. It
 * is a convenience redirect, never an access check: the role guards of the areas are the authority.
 */
export async function signedInLandingPath(): Promise<string | null> {
  const store = await cookies();
  // No Supabase cookie at all: nobody is signed in, and Supabase is not contacted.
  if (!store.getAll().some((c) => c.name.startsWith("sb-"))) return null;
  try {
    const supabase = await serverClient();
    const { data } = await supabase.auth.getUser();
    if (!data.user) return null;
    const [profile] = await db().select({ role: profiles.role }).from(profiles).where(eq(profiles.id, data.user.id)).limit(1);
    return profile ? landingPathFor(profile.role) : null;
  } catch {
    return null;
  }
}
