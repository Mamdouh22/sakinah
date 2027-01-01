"use client";
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Field } from "@/components/ui/Field";
import { Textarea } from "@/components/ui/Textarea";
import { Checkbox } from "@/components/ui/Checkbox";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { useHydrated } from "@/components/auth/use-hydrated";
import { readOwnSettings, saveOwnSettings } from "@/lib/professional/actions";
import type { SettingsResult, SettingsEditor as Editor } from "@/lib/professional/settings";
import { settingsFromForm, type SettingsField, type SettingsFormValues } from "@/lib/validation/rules/booking-settings";

function formValues(value: Editor): SettingsFormValues {
  return { priceIndividualMinor: value.priceIndividualMinor === null ? "" : String(value.priceIndividualMinor / 100),
    priceCoupleMinor: value.priceCoupleMinor === null ? "" : String(value.priceCoupleMinor / 100), holdHours: String(value.holdHours),
    policyAr: value.policyAr, policyEn: value.policyEn, acceptsShortNotice: value.acceptsShortNotice,
    instapayAddress: value.instapayAddress, vodafoneCashNumber: value.vodafoneCashNumber };
}
export function SettingsEditor({ initial }: { initial: SettingsResult }) {
  const t = useTranslations("settingsEditor");
  const [saved, setSaved] = useState(initial.ok ? initial.settings : null);
  const [draft, setDraft] = useState(initial.ok ? formValues(initial.settings) : null);
  const [status, setStatus] = useState(initial.ok ? "" : initial.error);
  const [field, setField] = useState<SettingsField | null>(null);
  const [busy, setBusy] = useState(false);
  const hydrated = useHydrated();
  const feedback = useRef<HTMLDivElement>(null), form = useRef<HTMLFormElement>(null);
  useEffect(() => { if (status && draft) feedback.current?.scrollIntoView({ block: "nearest" }); }, [status, draft]);
  function change(patch: Partial<SettingsFormValues>) { setDraft(old => old ? { ...old, ...patch } : old); setStatus(""); setField(null); }
  function result(value: SettingsResult) {
    if (value.ok) { setSaved(value.settings); setDraft(formValues(value.settings)); setField(null); setStatus("saved"); }
    else { setStatus(value.error === "invalid" ? `errors.${value.field}` : value.error); setField(value.field ?? null); }
  }
  async function reload() { setBusy(true); try { result(await readOwnSettings()); } catch { setStatus("uncertain"); } finally { setBusy(false); } }
  async function save() {
    if (!draft || !saved) return;
    const valid = settingsFromForm(draft);
    if (!valid.ok) { setField(valid.field); setStatus(`errors.${valid.field}`); return; }
    setBusy(true);
    try { result(await saveOwnSettings(saved.editorVersion, valid.value)); } catch { setStatus("uncertain"); } finally { setBusy(false); }
  }
  const error = (name: SettingsField) => field === name ? t(`errors.${name}`) : undefined;
  return <div className="flex min-w-0 flex-col gap-6">
    <h1 className="text-page font-semibold text-deep">{t("heading")}</h1>
    <p className="text-ui text-ink-2">{t("draftCopy")}</p>
    {saved ? <p data-testid="settings-readiness" className="text-body">{t(saved.ready ? "ready" : "incomplete")}</p> : null}
    {draft ? <form ref={form} method="post" noValidate onSubmit={event => { event.preventDefault(); void save(); }} className="flex min-w-0 flex-col gap-6">
      <fieldset disabled={busy || !hydrated} className="flex min-w-0 flex-col gap-6">
        <Card className="[&>div]:flex [&>div]:min-w-0 [&>div]:flex-col [&>div]:gap-4">
          {(["priceIndividualMinor", "priceCoupleMinor", "holdHours"] as const).map(name => <Field key={name} name={name} label={t(name)} value={draft[name]} inputMode="numeric" dir="ltr" error={error(name)} showError onChange={event => change({ [name]: event.target.value })} />)}
          <Checkbox name="acceptsShortNotice" checked={draft.acceptsShortNotice} label={t("acceptsShortNotice")} error={error("acceptsShortNotice")} onChange={event => change({ acceptsShortNotice: event.target.checked })} />
        </Card>
        <Card className="[&>div]:flex [&>div]:min-w-0 [&>div]:flex-col [&>div]:gap-4">
          <p className="text-ui text-ink-2">{t("policyHelp")}</p>
          {(["policyAr", "policyEn"] as const).map(name => <Textarea key={name} name={name} label={t(name)} dir="auto" max={5000} counterText={(_count,max) => `${[...(draft[name] ?? "")].length} / ${max}`} value={draft[name] ?? ""} error={error(name)} onChange={event => change({ [name]: event.target.value })} />)}
        </Card>
        <Card className="[&>div]:flex [&>div]:min-w-0 [&>div]:flex-col [&>div]:gap-4">
          <p className="text-ui text-ink-2">{t("paymentHelp")}</p>
          {(["instapayAddress", "vodafoneCashNumber"] as const).map(name => <Field key={name} name={name} label={t(name)} dir="ltr" value={draft[name] ?? ""} error={error(name)} showError onChange={event => change({ [name]: event.target.value })} />)}
        </Card>
      </fieldset>
      <div ref={feedback} className="flex scroll-mb-24 flex-col gap-3">
        {status ? <p role="status" className="break-words text-ui">{t(status)}</p> : null}
        {field && field !== "form" ? <a href={`#settings-${field}`} className="focus-ring flex min-h-touch items-center self-start rounded-button text-primary underline" onClick={event => {
          event.preventDefault(); form.current?.querySelector<HTMLElement>(`[name="${field}"]`)?.focus();
        }}>{t("focusError")}</a> : null}
        <div className="flex flex-wrap gap-3"><Button type="submit" disabled={busy || !hydrated}>{t(busy ? "saving" : "save")}</Button><Button variant="ghost" disabled={busy || !hydrated} onClick={() => void reload()}>{t("reload")}</Button></div>
      </div>
    </form> : <><p role="status">{t(status || "unavailable")}</p><Button disabled={busy || !hydrated} onClick={() => void reload()}>{t("reload")}</Button></>}
  </div>;
}
