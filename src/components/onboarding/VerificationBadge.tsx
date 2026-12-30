import { useTranslations } from "next-intl";
import { Icon } from "@/components/ui/Icon";

/**
 * G49: a small icon-plus-label mark, never an icon alone. It takes the derived boolean (`hasVerificationBadge`, worked out
 * from current rows each time, never stored) and draws nothing when it is false. Neutral tokens, so it never reads as a
 * status colour. The accessible name says what the mark means.
 */
export function VerificationBadge({ verified, concise = false }: { verified: boolean; concise?: boolean }) {
  const t = useTranslations("badge");
  if (!verified) return null;
  return (
    <span
      role="img"
      aria-label={t(concise ? "label" : "name")}
      data-testid="verification-badge"
      className="inline-flex min-h-7 items-center gap-1 rounded-pill bg-sand px-3 text-ui font-medium text-primary"
    >
      <Icon name="verified" className="text-card" />
      <span aria-hidden="true">{t("label")}</span>
    </span>
  );
}
