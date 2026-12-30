import { getTranslations, setRequestLocale } from "next-intl/server";
import { FormAlert, type FormAlertState } from "@/components/auth/FormAlert";
import { SignInForm } from "@/components/auth/SignInForm";
import { redirectIfSignedIn } from "@/lib/auth/guards";
import { continuationAuthority } from "@/lib/booking/continuation-http";
import { readContinuation } from "@/lib/booking/continuation";
import { db } from "@/lib/db/client";

/** The notices the address may ask for: a fixed list, nothing else is ever shown from the address (contracts/routes-and-guards.md). */
const NOTICES: Record<string, FormAlertState> = {
  confirmed: "emailConfirmed",
  passwordSaved: "passwordSaved",
  sessionExpired: "sessionEnded",
};

const one = (value: string | string[] | undefined) => (typeof value === "string" ? value : undefined);

/** Sign-in (US2). A signed-in visitor is sent to their own area (FR-030a). */
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ notice?: string | string[]; next?: string | string[] }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  await redirectIfSignedIn(locale);
  const query = await searchParams;
  const contextId = one(query.next)?.match(/^(?:\/en)?\/reserve\/continue\/([a-f0-9-]{36})$/)?.[1];
  const authority = contextId ? await continuationAuthority(contextId) : null;
  const context = authority ? await readContinuation(db(), authority) : null;
  const notice = NOTICES[one(query.notice) ?? ""];
  const t = await getTranslations("auth.signIn");
  return (
    <div className="flex flex-col gap-5">
      <h1 className="m-0 text-page text-ink">{t("title")}</h1>
      {notice ? <FormAlert state={notice} /> : null}
      <SignInForm next={one(query.next)} bookingSignup={context?.bookingId ? context.id : undefined} />
    </div>
  );
}
