"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Link, useRouter } from "@/i18n/navigation";
import { resendConfirmation, signUp } from "@/lib/auth/actions";
import { fieldCodeKey, type FieldCode, type SignUpField } from "@/lib/auth/sign-up-codes";
import { displayMobile, passwordConfirm, validate } from "@/lib/validation";
import { CheckRow } from "./CheckRow";
import { FormAlert } from "./FormAlert";
import { PasswordField } from "./PasswordField";
import { useHydrated } from "./use-hydrated";
import { ltrValueClass } from "./value-align";

/** Where the sign-up form leaves the address for the "check your email" page (page state, not the URL). */
export const CHECK_EMAIL_STORAGE_KEY = "sk_check_email";

type Values = { fullName: string; email: string; mobile: string; password: string; passwordConfirm: string; acceptTerms: boolean };
type Errors = Partial<Record<SignUpField, FieldCode>>;

const EMPTY: Values = { fullName: "", email: "", mobile: "", password: "", passwordConfirm: "", acceptTerms: false };

/** The same rules the server applies, so a field can show its message before anything is sent. */
function checkValues(v: Values): Errors {
  const out: Errors = {};
  const run = (field: SignUpField, value: string, rule: "name" | "email" | "mobile" | "password") => {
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
  const terms = validate("terms", v.acceptTerms ? "on" : "");
  if (!terms.ok) out.acceptTerms = terms.code;
  return out;
}

export function SignUpForm() {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const [values, setValues] = useState<Values>(EMPTY);
  const [submitted, setSubmitted] = useState(false);
  const [serverErrors, setServerErrors] = useState<Errors>({});
  const [alert, setAlert] = useState<{ kind: "taken"; taken: "email" | "mobile" } | { kind: "paused"; minutes: number } | { kind: "generic" } | null>(null);
  const [resendNote, setResendNote] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const ready = useHydrated();

  const clientErrors = checkValues(values);
  const message = (code: FieldCode | undefined) => (code ? t(fieldCodeKey(code) as never) : undefined);
  const errorFor = (field: SignUpField) => message(serverErrors[field] ?? clientErrors[field]);

  function change<K extends keyof Values>(field: K, value: Values[K]) {
    setValues((current) => ({ ...current, [field]: value }));
    setServerErrors((current) => {
      if (!(field in current)) return current;
      const { [field as SignUpField]: _removed, ...rest } = current;
      void _removed;
      return rest;
    });
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    setAlert(null);
    setResendNote(null);
    if (Object.keys(clientErrors).length > 0) return;
    startTransition(async () => {
      const result = await signUp({
        fullName: values.fullName,
        email: values.email,
        mobile: values.mobile,
        password: values.password,
        passwordConfirm: values.passwordConfirm,
        acceptTerms: values.acceptTerms ? "on" : "",
        locale,
      });
      if (result.ok) {
        sessionStorage.setItem(CHECK_EMAIL_STORAGE_KEY, result.email);
        router.push("/sign-up/check-email");
        return;
      }
      if (result.code === "invalid") setServerErrors(result.fieldErrors);
      else if (result.code === "taken") {
        setServerErrors(result.fieldErrors);
        setAlert({ kind: "taken", taken: result.fieldErrors.email ? "email" : "mobile" });
      } else if (result.code === "auth.paused") setAlert({ kind: "paused", minutes: result.retryInMinutes });
      else setAlert({ kind: "generic" });
    });
  }

  function resend() {
    startTransition(async () => {
      const result = await resendConfirmation({ identifier: values.email, locale });
      if (result.ok) setResendNote(t("auth.confirmationResent"));
      else if (result.code === "auth.cooldown") setResendNote(t("auth.cooldown"));
      else if (result.code === "auth.paused") setAlert({ kind: "paused", minutes: result.retryInMinutes });
    });
  }

  const align = ltrValueClass(locale);

  // method=post: if the browser ever sends the form itself, what was typed (a password) never goes into the address.
  return (
    <form noValidate method="post" onSubmit={onSubmit} className="flex flex-col gap-4" data-testid="sign-up-form" data-ready={ready}>
      {alert?.kind === "taken" ? <FormAlert state="alreadyRegistered" taken={alert.taken} onResend={resend} /> : null}
      {alert?.kind === "paused" ? <FormAlert state="paused" retryInMinutes={alert.minutes} /> : null}
      {alert?.kind === "generic" ? <Alert tone="blocking" title={t("auth.genericError")} polite /> : null}
      {resendNote ? <Alert tone="info" title={resendNote} polite /> : null}

      <Field
        label={t("auth.fields.fullName")}
        name="fullName"
        autoComplete="name"
        value={values.fullName}
        onChange={(e) => change("fullName", e.target.value)}
        error={errorFor("fullName")}
        showError={submitted}
        disabled={pending}
      />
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
        showError={submitted}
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
        showError={submitted}
        disabled={pending}
      />
      <PasswordField
        name="password"
        autoComplete="new-password"
        value={values.password}
        onChange={(e) => change("password", e.target.value)}
        error={errorFor("password")}
        showError={submitted}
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
        showError={submitted}
        disabled={pending}
      />
      <CheckRow
        phrase="acceptTerms"
        links={{ terms: "/terms", privacy: "/privacy" }}
        name="acceptTerms"
        checked={values.acceptTerms}
        onChange={(e) => change("acceptTerms", e.target.checked)}
        error={submitted ? message(serverErrors.acceptTerms ?? clientErrors.acceptTerms) : undefined}
        disabled={pending}
      />

      <Button type="submit" loading={pending} disabled={!ready} className="w-full">
        {t("auth.signUp.submit")}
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

