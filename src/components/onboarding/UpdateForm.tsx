"use client";

import { useCallback, useState, useTransition, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { FormAlert } from "@/components/auth/FormAlert";
import { useHydrated } from "@/components/auth/use-hydrated";
import { ltrValueClass } from "@/components/auth/value-align";
import { Link, useRouter } from "@/i18n/navigation";
import type { FieldCode } from "@/lib/auth/sign-up-codes";
import { resubmitApplication } from "@/lib/onboarding/actions";
import { applyCodeKey, type ApplyField } from "@/lib/onboarding/apply-codes";
import { CERTIFICATES_MAX, validate } from "@/lib/validation";
import { DocumentList, type DocumentRow } from "./DocumentList";
import { DocumentsField, type DocumentsValue } from "./DocumentsField";
import { SpecialtyPicker } from "./SpecialtyPicker";

type Props = {
  applicationId: string;
  details: { fullName: string; yearsOfExperience: number; specialtyCodes: string[]; licenceNumber: string | null };
  /** The current documents (replaced ones are never passed). */
  documents: DocumentRow[];
};

type Errors = Partial<Record<ApplyField, FieldCode>>;
const NO_DOCUMENTS: DocumentsValue = { identityId: null, certificateIds: [], busy: false };

/**
 * The update form for "needs more information" (US3). Exactly three things can change: the name, the application details
 * and the documents (owner decision 2026-12-13). There is no email or mobile field at all. It sends the typed fields,
 * the new upload ids and the ids of certificates the person drops; never a role, a status or file bytes. The identity
 * document can be replaced but not dropped.
 */
export function UpdateForm({ applicationId, details, documents }: Props) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const [fullName, setFullName] = useState(details.fullName);
  const [years, setYears] = useState(String(details.yearsOfExperience));
  const [licence, setLicence] = useState(details.licenceNumber ?? "");
  const [specialties, setSpecialties] = useState<string[]>(details.specialtyCodes);
  const [removed, setRemoved] = useState<string[]>([]);
  const [docs, setDocs] = useState<DocumentsValue>(NO_DOCUMENTS);
  const [submitted, setSubmitted] = useState(false);
  const [serverErrors, setServerErrors] = useState<Errors>({});
  const [alert, setAlert] = useState<{ kind: "paused"; minutes: number } | { kind: "generic" } | { kind: "uploading" } | { kind: "notEditable" } | null>(null);
  const [pending, startTransition] = useTransition();
  const ready = useHydrated();
  const onDocuments = useCallback((next: DocumentsValue) => setDocs(next), []);

  const keptCertificates = documents.filter((d) => d.kind === "certificate" && !removed.includes(d.id)).length;
  const clientErrors: Errors = {};
  const run = (field: ApplyField, value: string, rule: "name" | "years") => {
    const empty = validate("required", value);
    const result = empty.ok ? validate(rule, value) : empty;
    if (!result.ok) clientErrors[field] = result.code;
  };
  run("fullName", fullName, "name");
  run("yearsOfExperience", years, "years");
  const specialtyRule = validate("specialties", specialties.join(","));
  if (!specialtyRule.ok) clientErrors.specialties = specialtyRule.code;
  const licenceRule = validate("licence", licence);
  if (!licenceRule.ok) clientErrors.licenceNumber = licenceRule.code;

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
      const result = await resubmitApplication({
        applicationId,
        fullName,
        yearsOfExperience: years,
        specialties,
        licenceNumber: licence,
        identityUploadId: docs.identityId ?? "",
        certificateUploadIds: docs.certificateIds,
        removeDocumentIds: removed,
      });
      if (result.ok) {
        router.push("/application");
        router.refresh();
        return;
      }
      if (result.code === "invalid") setServerErrors(result.fieldErrors);
      else if (result.code === "application.notEditable") setAlert({ kind: "notEditable" });
      else setAlert({ kind: "generic" });
    });
  }

  const align = ltrValueClass(locale);
  const heading = "m-0 text-section text-ink";
  const toggle = (id: string) => setRemoved((current) => (current.includes(id) ? current.filter((x) => x !== id) : [...current, id]));

  return (
    <form noValidate method="post" onSubmit={onSubmit} className="flex flex-col gap-6" data-testid="update-form" data-ready={ready}>
      {alert?.kind === "paused" ? <FormAlert state="paused" retryInMinutes={alert.minutes} /> : null}
      {alert?.kind === "generic" ? <Alert tone="blocking" title={t("auth.genericError")} polite /> : null}
      {alert?.kind === "uploading" ? <Alert tone="warning" title={t("apply.documents.waitForUploads")} polite /> : null}
      {alert?.kind === "notEditable" ? (
        <Alert tone="info" title={t("application.notEditable")} links={[{ label: t("application.notEditableAction"), href: "/application" }]} />
      ) : null}

      <section aria-labelledby="update-details" className="flex flex-col gap-4">
        <h2 id="update-details" className={heading}>
          {t("application.update.detailsTitle")}
        </h2>
        <Field
          label={t("auth.fields.fullName")}
          name="fullName"
          autoComplete="name"
          value={fullName}
          onChange={(e) => {
            setFullName(e.target.value);
            clearServer("fullName");
          }}
          error={errorFor("fullName")}
          showError={submitted}
          disabled={pending}
        />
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

      <section aria-labelledby="update-current" className="flex flex-col gap-3">
        <h2 id="update-current" className={heading}>
          {t("application.update.currentDocuments")}
        </h2>
        <DocumentList
          documents={documents}
          renderExtra={(document) =>
            // The identity document is replaced below, never dropped. A certificate can be dropped, and the choice can be undone.
            document.kind === "certificate" ? (
              <button
                type="button"
                aria-pressed={removed.includes(document.id)}
                disabled={pending}
                onClick={() => toggle(document.id)}
                className="focus-ring inline-flex min-h-touch items-center rounded-pill px-3 text-ui text-clay-deep"
              >
                {removed.includes(document.id) ? t("application.documents.keep") : t("application.documents.remove")}
              </button>
            ) : null
          }
        />
        {removed.length > 0 ? (
          <p role="status" className="m-0 text-caption text-ink-2">
            {t("application.documents.willRemove")}: {removed.length}
          </p>
        ) : null}
      </section>

      <section aria-labelledby="update-new" className="flex flex-col gap-4">
        <h2 id="update-new" className={heading}>
          {t("application.update.newDocuments")}
        </h2>
        <DocumentsField
          applicationId={applicationId}
          onChange={onDocuments}
          identityHint={t("application.update.identityHint")}
          certificatesLabel={t("application.update.certificatesLabel")}
          certificateSlots={Math.max(0, CERTIFICATES_MAX - keptCertificates)}
          identityError={message(serverErrors.identity)}
          certificatesError={message(serverErrors.certificates)}
          disabled={pending}
        />
      </section>

      <div className="flex flex-col gap-3">
        <Button type="submit" loading={pending} disabled={!ready} className="w-full">
          {t("application.update.submit")}
        </Button>
        <Link href="/application" className="focus-ring inline-flex min-h-touch items-center justify-center rounded-pill px-3 text-ui font-medium text-primary underline">
          {t("application.update.back")}
        </Link>
      </div>
    </form>
  );
}
