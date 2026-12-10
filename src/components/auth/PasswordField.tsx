"use client";

import { useEffect, useRef, useState, type ComponentProps } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Field } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { ltrValueClass } from "./value-align";

type Props = Omit<ComponentProps<typeof Field>, "type" | "endAdornment" | "inputClassName" | "replaceHintOnError" | "dir" | "label" | "hint"> & {
  /** Defaults to "Password". Use the "New password" labels on the reset screen. */
  label?: string;
  /** Defaults to the whole password rule (G33). Pass an empty string for none (sign-in). */
  hint?: string;
};

/**
 * Password field with show and hide (G32). Hidden by default, hidden again after the form is submitted and when
 * the page is left. The button is 44px, at the end edge inside the field, with aria-pressed. The typed value is left to right.
 */
export function PasswordField({ label, hint, ...rest }: Props) {
  const t = useTranslations("auth.fields");
  const locale = useLocale();
  const [visible, setVisible] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const hide = () => setVisible(false);
    const form = wrapRef.current?.closest("form");
    form?.addEventListener("submit", hide);
    window.addEventListener("pagehide", hide);
    return () => {
      form?.removeEventListener("submit", hide);
      window.removeEventListener("pagehide", hide);
    };
  }, []);

  return (
    <div ref={wrapRef}>
      <Field
        autoComplete="current-password"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        {...rest}
        label={label ?? t("password")}
        hint={hint === undefined ? t("passwordHint") : hint || undefined}
        replaceHintOnError
        type={visible ? "text" : "password"}
        dir="ltr"
        inputClassName={ltrValueClass(locale)}
        endAdornment={
          <button
            type="button"
            aria-pressed={visible}
            aria-label={visible ? t("hidePassword") : t("showPassword")}
            disabled={rest.disabled}
            onClick={() => setVisible((v) => !v)}
            className="focus-ring inline-flex size-hit-password items-center justify-center rounded-pill text-ink-2 disabled:cursor-not-allowed disabled:text-ink-3"
          >
            <Icon name={visible ? "visibility_off" : "visibility"} />
          </button>
        }
      />
    </div>
  );
}
