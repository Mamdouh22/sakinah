import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import { db } from "@/lib/db/client";
import { getAccountState } from "@/lib/auth/guards";
import { readContinuation, bridgePath } from "@/lib/booking/continuation";
import { continuationAuthority } from "@/lib/booking/continuation-http";
import { BookingAttachment } from "@/components/booking/BookingAccount";
import { Button } from "@/components/ui/Button";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params, t = await getTranslations("bookingAuth"), authority = await continuationAuthority(id);
  const row = authority ? await readContinuation(db(), authority) : null;
  if (!row) return <p role="alert">{t("refused")}</p>;
  const state = await getAccountState();
  return <div className="mx-auto flex max-w-xl flex-col gap-6">
    <h1 className="text-page text-deep">{t("title")}</h1><p>{t("optional")}</p>
    {state.kind === "ok" ? <BookingAttachment id={id} selection={!row.bookingId} /> : <>
      <Button href={`/sign-in?next=${encodeURIComponent(bridgePath(id))}`}>{t("signIn")}</Button>
      {row.bookingId ? <Button variant="ghost" href={`/sign-up?booking=${id}`}>{t("signUp")}</Button> : null}
    </>}
    <Button variant="ghost" href={row.bookingId ? `/reserve/summary/${row.bookingId}` : `/reserve?attempt=${row.attemptId}`}>{t("guest")}</Button>
  </div>;
}
