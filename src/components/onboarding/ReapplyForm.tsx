"use client";

import { useCallback, useState, useTransition, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Dropdown } from "@/components/ui/Dropdown";
import { Field } from "@/components/ui/Field";
import { CheckRow } from "@/components/auth/CheckRow";
import { FormAlert } from "@/components/auth/FormAlert";
import { useHydrated } from "@/components/auth/use-hydrated";
import { ltrValueClass } from "@/components/auth/value-align";
import { Link, useRouter } from "@/i18n/navigation";
import type { FieldCode } from "@/lib/auth/sign-up-codes";
import { reapplyApplication } from "@/lib/onboarding/actions";
import { applyCodeKey, type ApplyField } from "@/lib/onboarding/apply-codes";
import { validate } from "@/lib/validation";
import { DocumentsField, type DocumentsValue } from "./DocumentsField";
import { SpecialtyPicker } from "./SpecialtyPicker";

type Errors = Partial<Record<ApplyField, FieldCode>>;
const NO_DOCUMENTS: DocumentsValue = { identityId: null, certificateIds: [], busy: false };

/**
 * Apply again after a rejection (US3, FR-024): the application details only. The account's name, email and mobile number
 * are kept and never asked again. It sends the typed fields and the upload ids; never a role or a status.
 */
export function ReapplyForm() {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const [specialties, setSpecialties] = useState<string[]>([]);
  const [years, setYears] = useState("");
  const [licence, setLicence] = useState("");
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [docs, setDocs] = useState<DocumentsValue>(NO_DOCUMENTS);
  const [applicationId] = useState(() => crypto.randomUUID());
  const [submitted, setSubmitted] = useState(false);
  const [serverErrors, setServerErrors] = useState<Errors>({});
  const [alert, setAlert] = useState<{ kind: "paused"; minutes: number } | { kind: "generic" } | { kind: "uploading" } | { kind: "notEditable" } | null>(null);
  const [pending, startTransition] = useTransition();
  const ready = useHydrated();
  const onDocuments = useCallback((next: DocumentsValue) => setDocs(next), []);

  const clientErrors: Errors = {};
  const emptyYears = validate("required", years);
  const yearsRule = emptyYears.ok ? validate("years", years) : emptyYears;
  if (!yearsRule.ok) clientErrors.yearsOfExperience = yearsRule.code;
  const specialtyRule = validate("specialties", specialties.join(","));
  if (!specialtyRule.ok) clientErrors.specialties = specialtyRule.code;
  const licenceRule = validate("licence", licence);
  if (!licenceRule.ok) clientErrors.licenceNumber = licenceRule.code;
  const identityRule = validate("identityDocument", docs.identityId ? "1" : "0");
  if (!identityRule.ok) clientErrors.identity = identityRule.code;
  const termsRule = validate("terms", acceptTerms ? "on" : "");
  if (!termsRule.ok) clientErrors.acceptTerms = termsRule.code;

  const message = (code: FieldCode | undefined) => (code ? t(applyCodeKey(code) as never) : undefined);
  const errorFor = (field: ApplyField) => message(serverErrors[field] ?? clientErrors[field]);
  const clearServer = (field: ApplyField) =>
    setServerErrors((current) => {
      if (!(field in current)) return current;
      const { [field]: _gone, ...rest } = current;
      void _gone;
      return rest;
    });

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    setAlert(null);
    if (docs.busy) return setAlert({ kind: "uploading" });
    if (Object.keys(clientErrors).length > 0) return;
    startTransition(async () => {
      const result = await reapplyApplication({
        professionalType: "therapist",
        specialties,
        yearsOfExperience: years,
        licenceNumber: licence,
        acceptTerms: acceptTerms ? "on" : "",
        applicationId,
        identityUploadId: docs.identityId ?? "",
        certificateUploadIds: docs.certificateIds,
      });
      if (result.ok) {
        router.push("/application");
        router.refresh();
        return;
      }
      if (result.code === "invalid") setServerErrors(result.fieldErrors);
      else if (result.code === "auth.paused") setAlert({ kind: "paused", minutes: result.retryInMinutes });
      else if (result.code === "application.notEditable") setAlert({ kind: "notEditable" });
      else setAlert({ kind: "generic" });
    });
  }

  const align = ltrValueClass(locale);
  const heading = "m-0 text-section text-ink";

  return (
    <form noValidate method="post" onSubmit={onSubmit} className="flex flex-col gap-6" data-testid="reapply-form" data-ready={ready}>
      {alert?.kind === "paused" ? <FormAlert state="paused" retryInMinutes={alert.minutes} /> : null}
      {alert?.kind === "generic" ? <Alert tone="blocking" title={t("auth.genericError")} polite /> : null}
      {alert?.kind === "uploading" ? <Alert tone="warning" title={t("apply.documents.waitForUploads")} polite /> : null}
      {alert?.kind === "notEditable" ? (
        <Alert tone="info" title={t("application.notEditable")} links={[{ label: t("application.notEditableAction"), href: "/application" }]} />
      ) : null}

      <section aria-labelledby="reapply-professional" className="flex flex-col gap-4">
        <h2 id="reapply-professional" className={heading}>
          {t("apply.sections.professional")}
        </h2>
        <Dropdown label={t("apply.fields.professionalType")} options={[{ value: "therapist", label: t("apply.types.therapist"), text: t("apply.types.therapist") }]} value="therapist" disabled={pending} />
        <SpecialtyPicker
          value={specialties}
          onChange={(next) => {
            setSpecialties(next);
            clearServer("specialties");
          }}
          error={submitted ? errorFor("specialties") : undefined}
          disabled={pending}
        />
        <Field
          label={t("apply.fields.yearsOfExperience")}
          hint={t("apply.hints.years")}
          name="yearsOfExperience"
          inputMode="numeric"
          dir="ltr"
          inputClassName={align}
          value={years}
          onChange={(e) => {
            setYears(e.target.value);
            clearServer("yearsOfExperience");
          }}
          error={errorFor("yearsOfExperience")}
          showError={submitted}
          disabled={pending}
        />
        <Field
          label={t("apply.fields.licenceNumber")}
          hint={t("apply.hints.licence")}
          name="licenceNumber"
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          dir="ltr"
          inputClassName={align}
          value={licence}
          onChange={(e) => {
            setLicence(e.target.value);
            clearServer("licenceNumber");
          }}
          error={errorFor("licenceNumber")}
          showError={submitted}
          disabled={pending}
        />
      </section>

      <section aria-labelledby="reapply-documents" className="flex flex-col gap-4">
        <h2 id="reapply-documents" className={heading}>
          {t("apply.sections.documents")}
        </h2>
        <DocumentsField
          applicationId={applicationId}
          onChange={onDocuments}
          identityError={submitted ? errorFor("identity") : serverErrors.identity ? message(serverErrors.identity) : undefined}
          certificatesError={errorFor("certificates")}
          disabled={pending}
        />
      </section>

      <section aria-labelledby="reapply-terms" className="flex flex-col gap-4">
        <h2 id="reapply-terms" className={heading}>
          {t("apply.sections.terms")}
        </h2>
        <CheckRow
          phrase="acceptTerms"
          links={{ terms: "/terms", privacy: "/privacy" }}
          name="acceptTerms"
          checked={acceptTerms}
          onChange={(e) => {
            setAcceptTerms(e.target.checked);
            clearServer("acceptTerms");
          }}
          error={submitted ? errorFor("acceptTerms") : undefined}
          disabled={pending}
        />
      </section>

      <div className="flex flex-col gap-3">
        <Button type="submit" loading={pending} disabled={!ready} className="w-full">
          {t("application.reapply.submit")}
        </Button>
        <Link href="/application" className="focus-ring inline-flex min-h-touch items-center justify-center rounded-pill px-3 text-ui font-medium text-primary underline">
          {t("application.reapply.back")}
        </Link>
      </div>
    </form>
  );
}
