import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { bookingContext } from "@/lib/booking/context";
import { reservationForm } from "@/lib/booking/service";
import { ReservationForm } from "@/components/booking/ReservationForm";
export default async function Page({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ attempt?: string }> }) {
  await connection();
  const locale = (await params).locale === "en" ? "en" : "ar", { attempt } = await searchParams;
  const deps = typeof attempt === "string" ? await bookingContext(locale, { attemptId: attempt }) : null;
  const result = deps ? await reservationForm(deps, attempt!, locale) : null;
  if (result?.ok && "bookingId" in result) redirect({ href: `/reserve/summary/${result.bookingId}`, locale });
  const t = await getTranslations("validation");
  return result?.ok && result.form ? <ReservationForm key={result.form.offer.offerId} data={result.form} guest={deps?.authority.kind === "guest"} /> : <p role="alert">{t(result && !result.ok ? result.code : "booking.authority")}</p>;
}
