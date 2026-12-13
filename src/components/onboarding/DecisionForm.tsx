"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { Textarea } from "@/components/ui/Textarea";
import { useHydrated } from "@/components/auth/use-hydrated";
import { useRouter } from "@/i18n/navigation";
import { decideApplication } from "@/lib/onboarding/actions";
import { REASON_MAX, validate } from "@/lib/validation";

type Decision = "approve" | "needs_info" | "reject";
const DECISIONS: { value: Decision; label: "approve" | "needsInfo" | "reject" }[] = [
  { value: "approve", label: "approve" },
  { value: "needs_info", label: "needsInfo" },
  { value: "reject", label: "reject" },
];

type Props = {
  applicationId: string;
  /** The version the admin is looking at. The server refuses the decision if the applicant changed it since. */
  versionNo: number;
  /** The licence check is shown only when the applicant entered a licence number. */
  licenceEntered: boolean;
  /** The language the applicant reads: the admin writes the reason in it. */
  applicantLanguage: "ar" | "en";
};

/**
 * G47, the decision column: the identity check (always), the licence check (only with a licence number), three decision
 * buttons, a reason box with a 10 to 500 counter for "more information" and "reject", and one confirm button. Nothing
 * is sent until the admin picks a decision and presses confirm, so a stray tap cannot decide an application. It sends
 * the application id, the version, the decision and the typed fields: never a role, a status or the admin's id (the
 * server takes that from the session).
 */
export function DecisionForm({ applicationId, versionNo, licenceEntered, applicantLanguage }: Props) {
  const t = useTranslations();
  const router = useRouter();
  const ready = useHydrated();
  const [decision, setDecision] = useState<Decision | null>(null);
  const [identity, setIdentity] = useState(false);
  const [licence, setLicence] = useState(false);
  const [reason, setReason] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [serverCode, setServerCode] = useState<string | null>(null);
  const [serverReason, setServerReason] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const needsReason = decision === "needs_info" || decision === "reject";
  const identityError = submitted && decision === "approve" && !identity ? t("adminApplications.errors.review.identityCheckRequired") : undefined;
  const reasonRule = needsReason ? validate("reason", reason) : null;
  const reasonCode = serverReason ?? (submitted && reasonRule && !reasonRule.ok ? reasonRule.code : null);
  const reasonError = reasonCode ? t(`validation.${reasonCode}` as never) : undefined;

  function choose(next: Decision) {
    setDecision(next);
    setSubmitted(false);
    setServerCode(null);
    setServerReason(null);
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!decision) return;
    setSubmitted(true);
    setServerCode(null);
    setServerReason(null);
    if (decision === "approve" && !identity) return;
    if (needsReason && reasonRule && !reasonRule.ok) return;
    startTransition(async () => {
      const result = await decideApplication({
        applicationId,
        versionNo,
        decision,
        identityCheck: identity,
        licenceCheck: licenceEntered ? licence : false,
        reason: needsReason ? reason : "",
      });
      if (result.ok) {
        // The list confirms the decision and shows the new status.
        router.push(`/admin/applications?decided=${decision}`);
        router.refresh();
        return;
      }
      if ("field" in result) setServerReason(result.code);
      else setServerCode(result.code);
    });
  }

  const selectedVariant = (value: Decision) => (decision === value ? (value === "reject" ? "clayFilled" : "primary") : value === "reject" ? "clayOutline" : "ghost");

  return (
    <form noValidate method="post" onSubmit={onSubmit} className="flex flex-col gap-5" data-testid="decision-form" data-ready={ready}>
      {serverCode === "review.alreadyDecided" || serverCode === "review.notReviewable" ? (
        <Alert tone="warning" title={t(`adminApplications.errors.${serverCode}` as never)} links={[{ label: t("adminApplications.decision.back"), href: "/admin/applications" }]} />
      ) : null}
      {serverCode === "review.tryAgain" || serverCode === "review.identityCheckRequired" ? <Alert tone="blocking" title={t(`adminApplications.errors.${serverCode}` as never)} polite /> : null}

      <fieldset className="m-0 flex min-w-0 flex-col gap-1 border-0 p-0">
        <legend className="p-0 pb-1 text-ui font-medium text-ink">{t("adminApplications.decision.checks")}</legend>
        <Checkbox name="identityCheck" label={t("adminApplications.decision.identityCheck")} checked={identity} onChange={(e) => setIdentity(e.target.checked)} error={identityError} disabled={pending} />
        {licenceEntered ? (
          <>
            <Checkbox name="licenceCheck" label={t("adminApplications.decision.licenceCheck")} checked={licence} onChange={(e) => setLicence(e.target.checked)} disabled={pending} />
            <p className="m-0 text-caption text-ink-3">{t("adminApplications.decision.licenceHint")}</p>
          </>
        ) : (
          <p className="m-0 text-caption text-ink-3">{t("adminApplications.decision.noLicence")}</p>
        )}
      </fieldset>

      <div role="group" aria-label={t("adminApplications.decision.choose")} className="flex flex-col gap-2" data-testid="decision-buttons">
        {DECISIONS.map(({ value, label }) => (
          <Button
            key={value}
            size="md"
            variant={selectedVariant(value)}
            icon={decision === value ? "check" : undefined}
            aria-pressed={decision === value}
            data-decision={value}
            disabled={pending}
            onClick={() => choose(value)}
          >
            {t(`adminApplications.decision.${label}`)}
          </Button>
        ))}
      </div>

      {needsReason ? (
        <Textarea
          key={decision}
          name="reason"
          dir="auto"
          lang={applicantLanguage}
          label={t(`adminApplications.decision.reasonLabel.${decision}`)}
          hint={t("adminApplications.decision.reasonHint", { language: t(`adminApplications.decision.languages.${applicantLanguage}`) })}
          max={REASON_MAX}
          counterText={(count, max) => t("adminApplications.decision.counter", { count: String(count), max: String(max) })}
          defaultValue={reason}
          onChange={(e) => {
            setReason(e.target.value);
            setServerReason(null);
          }}
          error={reasonError}
          disabled={pending}
        />
      ) : null}

      {decision ? (
        <Button type="submit" variant={decision === "reject" ? "clayFilled" : "primary"} loading={pending} disabled={!ready} className="w-full">
          {t(`adminApplications.decision.confirm.${decision}`)}
        </Button>
      ) : null}
    </form>
  );
}
