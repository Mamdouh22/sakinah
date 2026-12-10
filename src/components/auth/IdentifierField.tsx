"use client";

import { useState, type ComponentProps } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Field } from "@/components/ui/Field";
import { displayMobile, messageKey, validate } from "@/lib/validation";
import { ltrValueClass } from "./value-align";

type Props = Omit<ComponentProps<typeof Field>, "type" | "inputClassName" | "dir" | "label" | "error" | "value" | "defaultValue" | "onChange"> & {
  label?: string;
  /** A message from the server. It wins over the rule check. */
  error?: string;
  defaultValue?: string;
  /** Called with what is typed, after the mobile number has been shown back in Western digits. */
  onValueChange?: (value: string) => void;
};

/**
 * One field for an email or a mobile number (G31). The value is always left to right and sits at the start edge
 * of the page. The check is the shared `loginIdentifier` rule. A mobile number typed with Arabic-Indic digits is
 * shown back in Western digits when the field is left.
 */
export function IdentifierField({ label, error, defaultValue = "", onValueChange, onBlur, ...rest }: Props) {
  const t = useTranslations("auth.fields");
  const tv = useTranslations("validation");
  const locale = useLocale();
  const [value, setValue] = useState(defaultValue);

  const required = validate("required", value);
  const rule = required.ok ? validate("loginIdentifier", value) : required;
  const ruleError = rule.ok ? undefined : tv(messageKey(rule.code));

  return (
    <Field
      autoComplete="username"
      autoCapitalize="none"
      autoCorrect="off"
      spellCheck={false}
      placeholder={t("identifierPlaceholder")}
      {...rest}
      label={label ?? t("identifier")}
      dir="ltr"
      inputClassName={ltrValueClass(locale)}
      value={value}
      error={error ?? ruleError}
      onChange={(e) => {
        setValue(e.target.value);
        onValueChange?.(e.target.value);
      }}
      onBlur={(e) => {
        const result = validate("mobile", value);
        if (result.ok) {
          const shown = displayMobile(result.value);
          if (shown !== value) {
            setValue(shown);
            onValueChange?.(shown);
          }
        }
        onBlur?.(e);
      }}
    />
  );
}
