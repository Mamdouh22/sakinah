"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Field } from "@/components/ui/Field";
import { messageKey, validate, type RuleName } from "@/lib/validation";

/**
 * A field wired to the validation module. The message comes from the `validation` namespace in the
 * current language. Field shows it only after the field is left, never on the first keystroke.
 */
export function ValidatedField({ rule, label, hint, type = "text", ltr = false, autoComplete }: {
  rule: RuleName;
  label: string;
  hint?: string;
  type?: "text" | "email" | "tel" | "password";
  ltr?: boolean;
  autoComplete?: string;
}) {
  const t = useTranslations("validation");
  const [value, setValue] = useState("");
  const result = validate(rule, value);
  return (
    <Field
      label={label}
      hint={hint}
      type={type}
      autoComplete={autoComplete}
      dir={ltr ? "ltr" : undefined}
      value={value}
      onChange={(e) => setValue(e.target.value)}
      error={result.ok ? undefined : t(messageKey(result.code))}
      data-rule={rule}
    />
  );
}
