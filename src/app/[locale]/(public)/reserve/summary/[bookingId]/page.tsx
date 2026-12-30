import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import { bookingContext } from "@/lib/booking/context";
import { reservationSummary } from "@/lib/booking/service";
import { ReservationSummary } from "@/components/booking/ReservationSummary";
import { BookingAccount } from "@/components/booking/BookingAccount";
export default async function Page({ params }: { params: Promise<{ locale: string; bookingId: string }> }) {
  await connection();
  const { locale: found, bookingId } = await params, locale = found === "en" ? "en" : "ar";
  const deps = await bookingContext(locale, { bookingId });
  const result = deps ? await reservationSummary(deps, bookingId) : null;
  const t = await getTranslations("validation");
  return result?.ok ? <div className="mx-auto max-w-3xl"><ReservationSummary data={result.booking} />{deps?.authority.kind === "guest" ? <BookingAccount bookingId={bookingId} /> : null}</div> : <p role="alert">{t("booking.authority")}</p>;
}
