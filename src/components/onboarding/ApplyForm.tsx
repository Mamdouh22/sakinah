"use client";

import { useCallback, useState, useTransition, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Dropdown } from "@/components/ui/Dropdown";
import { Field } from "@/components/ui/Field";
import { CheckRow } from "@/components/auth/CheckRow";
import { FormAlert } from "@/components/auth/FormAlert";
import { PasswordField } from "@/components/auth/PasswordField";
import { CHECK_EMAIL_STORAGE_KEY } from "@/components/auth/SignUpForm";
import { useHydrated } from "@/components/auth/use-hydrated";
import { ltrValueClass } from "@/components/auth/value-align";
import { Link, useRouter } from "@/i18n/navigation";
import type { FieldCode } from "@/lib/auth/sign-up-codes";
import { submitApplication } from "@/lib/onboarding/actions";
import { applyCodeKey, type ApplyField } from "@/lib/onboarding/apply-codes";
import { displayMobile, passwordConfirm, validate } from "@/lib/validation";
import { DocumentsField, type DocumentsValue } from "./DocumentsField";
import { SpecialtyPicker } from "./SpecialtyPicker";

type Values = {
  fullName: string;
  email: string;
  mobile: string;
  password: string;
  passwordConfirm: string;
  specialties: string[];
  years: string;
  licence: string;
  acceptTerms: boolean;
};
type Errors = Partial<Record<ApplyField, FieldCode>>;

const EMPTY: Values = { fullName: "", email: "", mobile: "", password: "", passwordConfirm: "", specialties: [], years: "", licence: "", acceptTerms: false };
const NO_DOCUMENTS: DocumentsValue = { identityId: null, certificateIds: [], busy: false };

/** The same rules the server applies (the shared validation module), so a field can show its message before anything is sent. */
function checkValues(v: Values, docs: DocumentsValue): Errors {
  const out: Errors = {};
  const run = (field: ApplyField, value: string, rule: "name" | "email" | "mobile" | "password" | "years") => {
    const empty = validate("required", value);
    const result = empty.ok ? validate(rule, value) : empty;
    if (!result.ok) out[field] = result.code;
  };
  run("fullName", v.fullName, "name");
  run("email", v.email, "email");
  run("mobile", v.mobile, "mobile");
  run("password", v.password, "password");
  const empty = validate("required", v.passwordConfirm);
  const match = empty.ok ? passwordConfirm(v.password, v.passwordConfirm) : empty;
  if (!match.ok) out.passwordConfirm = match.code;
  const specialties = validate("specialties", v.specialties.join(","));
  if (!specialties.ok) out.specialties = specialties.code;
  run("yearsOfExperience", v.years, "years");
  const licence = validate("licence", v.licence);
  if (!licence.ok) out.licenceNumber = licence.code;
  const identity = validate("identityDocument", docs.identityId ? "1" : "0");
  if (!identity.ok) out.identity = identity.code;
  const terms = validate("terms", v.acceptTerms ? "on" : "");
  if (!terms.ok) out.acceptTerms = terms.code;
  return out;
}

/**
 * The professional application form (G40). A single column at 360; at 768 and 1280 a centred card (set by the page) with
 * two columns only for the short pairs: email and mobile, password and confirmation. Sections: account, professional
 * details, documents, terms. It sends the typed fields and the upload ids only, never a role, a status or file bytes.
 */
export function ApplyForm() {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const [values, setValues] = useState<Values>(EMPTY);
  const [docs, setDocs] = useState<DocumentsValue>(NO_DOCUMENTS);
  const [applicationId] = useState(() => crypto.randomUUID());
  const [submitted, setSubmitted] = useState(false);
  const [serverErrors, setServerErrors] = useState<Errors>({});
  const [alert, setAlert] = useState<{ kind: "paused"; minutes: number } | { kind: "generic" } | { kind: "signedIn" } | { kind: "uploading" } | null>(null);
  const [pending, startTransition] = useTransition();
  const ready = useHydrated();
  const onDocuments = useCallback((next: DocumentsValue) => setDocs(next), []);

  const clientErrors = checkValues(values, docs);
  const message = (code: FieldCode | undefined) => (code ? t(applyCodeKey(code) as never) : undefined);
  const errorFor = (field: ApplyField) => message(serverErrors[field] ?? clientErrors[field]);

  function change<K extends keyof Values>(field: K, value: Values[K], serverField?: ApplyField) {
    setValues((current) => ({ ...current, [field]: value }));
    const key = serverField ?? (field as ApplyField);
    setServerErrors((current) => {
      if (!(key in current)) return current;
      const { [key]: _removed, ...rest } = current;
      void _removed;
      return rest;
    });
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    setAlert(null);
    if (docs.busy) return setAlert({ kind: "uploading" });
    if (Object.keys(clientErrors).length > 0) return;
    startTransition(async () => {
      const result = await submitApplication({
        fullName: values.fullName,
        email: values.email,
        mobile: values.mobile,
        password: values.password,
        passwordConfirm: values.passwordConfirm,
        professionalType: "therapist",
        specialties: values.specialties,
        yearsOfExperience: values.years,
        licenceNumber: values.licence,
        acceptTerms: values.acceptTerms ? "on" : "",
        applicationId,
        identityUploadId: docs.identityId ?? "",
        certificateUploadIds: docs.certificateIds,
        locale,
      });
      if (result.ok) {
        sessionStorage.setItem(CHECK_EMAIL_STORAGE_KEY, result.email);
        router.push("/sign-up/check-email");
        return;
      }
      if (result.code === "invalid" || result.code === "taken") setServerErrors(result.fieldErrors);
      else if (result.code === "auth.paused") setAlert({ kind: "paused", minutes: result.retryInMinutes });
      else if (result.code === "apply.alreadySignedIn") setAlert({ kind: "signedIn" });
      else setAlert({ kind: "generic" });
    });
  }

  const align = ltrValueClass(locale);
  const show = submitted;
  const heading = "m-0 text-section text-ink";

  // method=post: if the browser ever sends the form itself, what was typed (a password) never goes into the address.
  return (
    <form noValidate method="post" onSubmit={onSubmit} className="flex flex-col gap-6" data-testid="apply-form" data-ready={ready}>
      {alert?.kind === "paused" ? <FormAlert state="paused" retryInMinutes={alert.minutes} /> : null}
      {alert?.kind === "generic" ? <Alert tone="blocking" title={t("auth.genericError")} polite /> : null}
      {alert?.kind === "signedIn" ? <Alert tone="info" title={t("apply.alreadySignedIn")} polite /> : null}
      {alert?.kind === "uploading" ? <Alert tone="warning" title={t("apply.documents.waitForUploads")} polite /> : null}

      <section aria-labelledby="apply-account" className="flex flex-col gap-4">
        <h2 id="apply-account" className={heading}>
          {t("apply.sections.account")}
        </h2>
        <Field
          label={t("auth.fields.fullName")}
          name="fullName"
          autoComplete="name"
          value={values.fullName}
          onChange={(e) => change("fullName", e.target.value)}
          error={errorFor("fullName")}
          showError={show}
          disabled={pending}
        />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Field
            label={t("auth.fields.email")}
            name="email"
            type="email"
            autoComplete="email"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            dir="ltr"
            inputClassName={align}
            value={values.email}
            onChange={(e) => change("email", e.target.value)}
            error={errorFor("email")}
            showError={show}
            disabled={pending}
          />
          <Field
            label={t("auth.fields.mobile")}
            name="mobile"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            dir="ltr"
            inputClassName={align}
            value={values.mobile}
            onChange={(e) => change("mobile", e.target.value)}
            onBlur={() => {
              // Any accepted form is shown back as 01XXXXXXXXX in Western digits.
              const result = validate("mobile", values.mobile);
              if (result.ok) change("mobile", displayMobile(result.value));
            }}
            error={errorFor("mobile")}
            showError={show}
            disabled={pending}
          />
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <PasswordField
            name="password"
            autoComplete="new-password"
            value={values.password}
            onChange={(e) => change("password", e.target.value)}
            error={errorFor("password")}
            showError={show}
            disabled={pending}
          />
          <PasswordField
            name="passwordConfirm"
            label={t("auth.fields.passwordConfirm")}
            hint=""
            autoComplete="new-password"
            value={values.passwordConfirm}
            onChange={(e) => change("passwordConfirm", e.target.value)}
            error={errorFor("passwordConfirm")}
            showError={show}
            disabled={pending}
          />
        </div>
      </section>

      <section aria-labelledby="apply-professional" className="flex flex-col gap-4">
        <h2 id="apply-professional" className={heading}>
          {t("apply.sections.professional")}
        </h2>
        {/* Only "therapist" is offered on this form; the other type is for a later slice (brief section 6). */}
        <Dropdown label={t("apply.fields.professionalType")} options={[{ value: "therapist", label: t("apply.types.therapist"), text: t("apply.types.therapist") }]} value="therapist" disabled={pending} />
        <SpecialtyPicker value={values.specialties} onChange={(next) => change("specialties", next)} error={show ? errorFor("specialties") : undefined} disabled={pending} />
        <Field
          label={t("apply.fields.yearsOfExperience")}
          hint={t("apply.hints.years")}
          name="yearsOfExperience"
          inputMode="numeric"
          dir="ltr"
          inputClassName={align}
          value={values.years}
          onChange={(e) => change("years", e.target.value, "yearsOfExperience")}
          error={errorFor("yearsOfExperience")}
          showError={show}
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
          value={values.licence}
          onChange={(e) => change("licence", e.target.value, "licenceNumber")}
          error={errorFor("licenceNumber")}
          showError={show}
          disabled={pending}
        />
      </section>

      <section aria-labelledby="apply-documents" className="flex flex-col gap-4">
        <h2 id="apply-documents" className={heading}>
          {t("apply.sections.documents")}
        </h2>
        <DocumentsField
          applicationId={applicationId}
          onChange={onDocuments}
          identityError={show ? errorFor("identity") : serverErrors.identity ? message(serverErrors.identity) : undefined}
          certificatesError={errorFor("certificates")}
          disabled={pending}
        />
      </section>

      <section aria-labelledby="apply-terms" className="flex flex-col gap-4">
        <h2 id="apply-terms" className={heading}>
          {t("apply.sections.terms")}
        </h2>
        <CheckRow
          phrase="acceptTerms"
          links={{ terms: "/terms", privacy: "/privacy" }}
          name="acceptTerms"
          checked={values.acceptTerms}
          onChange={(e) => change("acceptTerms", e.target.checked)}
          error={show ? message(serverErrors.acceptTerms ?? clientErrors.acceptTerms) : undefined}
          disabled={pending}
        />
      </section>

      <Button type="submit" loading={pending} disabled={!ready} className="w-full">
        {t("apply.submit")}
      </Button>

      <p className="m-0 text-center text-ui text-ink-2">
        {t("auth.signUp.haveAccount")}{" "}
        <Link href="/sign-in" className="focus-ring inline-flex min-h-touch items-center rounded-pill px-1 font-medium text-primary underline">
          {t("auth.signUp.signIn")}
        </Link>
      </p>
    </form>
  );
}
