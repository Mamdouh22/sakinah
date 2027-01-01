"use client";
import { useEffect, useId, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Field } from "@/components/ui/Field";
import { Textarea } from "@/components/ui/Textarea";
import { Dropdown } from "@/components/ui/Dropdown";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { SPECIALTY_CODES } from "@/lib/onboarding/specialties";
import { readOwnProfile, saveOwnProfile } from "@/lib/professional/actions";
import type { ProfileEditor as Editor, ProfileResult } from "@/lib/professional/repo";
import { validateProfessionalProfile } from "@/lib/validation/rules/professional-profile";
import type { CareerEntry } from "@/lib/validation/rules/professional-profile";

type DraftCareer = Omit<CareerEntry, "startYear" | "endYear"> & { startYear: number | string | null; endYear: number | string | null };
type Draft = Omit<Editor, "yearsOfExperience" | "career"> & { yearsOfExperience: number | string; career: DraftCareer[] };

export function ProfileEditor({ initial, professionalId }: { initial: ProfileResult; professionalId: string }) {
  const t = useTranslations("profileEditor"), st = useTranslations("specialties");
  const [value, setValue] = useState<Draft | null>(initial.ok ? initial.profile : null);
  const [status, setStatus] = useState(initial.ok ? "" : initial.error);
  const [busy, setBusy] = useState(false);
  const [custom, setCustom] = useState("");
  const [openCareer, setOpenCareer] = useState<Set<number>>(() => new Set());
  const form = useRef<HTMLFormElement>(null);
  const feedback = useRef<HTMLDivElement>(null);
  const errorId = useId();
  const errorField = status.startsWith("errors.") ? status.slice(7) : status === "handleTaken" ? "handle" : null;
  let errorTarget = errorField === "name" ? "publicDisplayName" : errorField === "experience" ? "yearsOfExperience" : errorField;
  if (value && (errorField === "specialties" || errorField === "career")) {
    const input: Partial<Draft> = { ...value };
    delete input.editorVersion;
    const invalid = (patch: Partial<typeof input>) => {
      const result = validateProfessionalProfile({ ...input, ...patch });
      return !result.ok && result.field === errorField;
    };
    if (errorField === "specialties") {
      const index = value.specialties.findIndex(entry => invalid({ specialties: [entry] }));
      errorTarget = index >= 0 && value.specialties[index].kind === "custom" ? `specialty-${index}` : "specialties";
    } else {
      const index = value.career.findIndex(entry => invalid({ career: [entry] }));
      if (index >= 0) {
        const baseline: DraftCareer = { kind: "education", title: "x", institution: "x", description: null, startYear: null, endYear: null };
        const field = (["title", "institution", "description", "startYear", "endYear"] as const).find(field => invalid({ career: [{ ...baseline, [field]: value.career[index][field] }] })) ?? "endYear";
        errorTarget = `career-${index}-${field}`;
      }
    }
  }
  const errorCareerIndex = errorTarget?.startsWith("career-") ? Number(errorTarget.split("-")[1]) : null;
  const fieldError = (name: string) => errorTarget === name ? t(status) : undefined;
  useEffect(() => {
    if (status && value) feedback.current?.scrollIntoView({ block: "nearest" });
  }, [status, value]);
  const change = (patch: Partial<Draft>) => { setValue(v => v ? { ...v, ...patch } : v); setStatus(""); };
  const message = (result: ProfileResult) => {
    if (result.ok) { setValue(result.profile); setStatus("saved"); }
    else setStatus(result.error === "invalid" ? `errors.${result.field}` : result.error);
  };
  async function refresh() { setBusy(true); try { message(await readOwnProfile()); } catch { setStatus("uncertain"); } finally { setBusy(false); } }
  async function save() {
    if (!value) return;
    const { editorVersion, ...input } = value;
    const valid = validateProfessionalProfile(input);
    if (!valid.ok) { setStatus(`errors.${valid.field}`); return; }
    setBusy(true);
    try { message(await saveOwnProfile(editorVersion, input)); } catch { setStatus("uncertain"); } finally { setBusy(false); }
  }
  const options = (values: string[]) => values.map(value => ({ value, label: t(value), text: t(value) }));
  const reorder = (index: number, delta: number) => {
    if (!value) return;
    const entries = [...value.specialties], target = index + delta;
    if (target < 0 || target >= entries.length) return;
    [entries[index], entries[target]] = [entries[target], entries[index]];
    change({ specialties: entries });
  };
  const toggleCareer = (index: number) => setOpenCareer(prev => {
    const next = new Set(prev);
    if (next.has(index)) next.delete(index); else next.add(index);
    return next;
  });
  const reorderCareer = (index: number, delta: number) => {
    if (!value) return;
    const entries = [...value.career], target = index + delta;
    if (target < 0 || target >= entries.length) return;
    [entries[index], entries[target]] = [entries[target], entries[index]];
    change({ career: entries });
    setOpenCareer(prev => { const next = new Set<number>(); prev.forEach(i => next.add(i === index ? target : i === target ? index : i)); return next; });
  };
  const removeCareer = (index: number) => {
    if (!value) return;
    change({ career: value.career.filter((_, i) => i !== index) });
    setOpenCareer(prev => { const next = new Set<number>(); prev.forEach(i => { if (i < index) next.add(i); else if (i > index) next.add(i - 1); }); return next; });
  };
  const addCareer = () => {
    if (!value) return;
    const index = value.career.length;
    change({ career: [...value.career, { kind: "education", title: "", institution: "", description: null, startYear: null, endYear: null }] });
    setOpenCareer(prev => new Set(prev).add(index));
  };
  const previewHref = value ? `/professionals/${value.handle ?? professionalId}` : null;
  return <div className="flex min-w-0 flex-col gap-6">
    {!value ? <>
      <h1 className="text-page font-semibold text-deep">{t("heading")}</h1>
      {status ? <p role="status" className="break-words text-ui">{t(status)}</p> : null}
    </> : null}
    {value ? <form id={errorId} ref={form} noValidate onSubmit={e => { e.preventDefault(); void save(); }} className="flex min-w-0 flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h1 className="text-page font-semibold text-deep">{t("heading")}</h1>
        {previewHref ? <Button variant="ghost" href={previewHref}>{t("previewPublicPage")}</Button> : null}
      </div>
      <div ref={feedback} className="flex min-w-0 flex-col gap-2">
        <p role="status" className="break-words text-ui">{status ? t(status) : ""}</p>
        {errorTarget && errorField !== "protected" ? <a href={`#${errorId}`} className="focus-ring flex min-h-touch items-center text-ui text-primary underline" onClick={e => {
          e.preventDefault();
          const target = form.current?.querySelector<HTMLElement>(`[name="${errorTarget}"], [data-error-target="${errorTarget}"] button`);
          target?.focus();
        }}>{t("goToError")}</a> : null}
        <Button type="submit" disabled={busy} loading={busy} className="self-start">{t("save")}</Button>
      </div>
      <fieldset disabled={busy} className="grid min-w-0 grid-cols-1 gap-6 md:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-6">
          <Card className="[&>div]:flex [&>div]:min-w-0 [&>div]:flex-col [&>div]:gap-4">
            <Field name="publicDisplayName" error={fieldError("publicDisplayName")} showError label={t("name")} value={value.publicDisplayName} onChange={e => change({ publicDisplayName: e.target.value })} />
            <Field name="yearsOfExperience" error={fieldError("yearsOfExperience")} showError label={t("experience")} inputMode="numeric" dir="ltr" value={value.yearsOfExperience} onChange={e => change({ yearsOfExperience: e.target.value })} />
            <Field name="handle" error={fieldError("handle")} showError label={t("handle")} dir="ltr" value={value.handle ?? ""} onChange={e => change({ handle: e.target.value })} hint={t("handleHelp")} />
            <Textarea name="bio" error={fieldError("bio")} dir="auto" label={t("bio")} max={600} counterText={(_count,max) => `${[...(value.bio ?? "")].length} / ${max}`} value={value.bio ?? ""} onChange={e => change({ bio: e.target.value })} />
            <div data-error-target="gender"><Dropdown error={fieldError("gender")} label={t("gender")} options={options(["unstated", "male", "female"])} value={value.gender ?? "unstated"} onChange={gender => change({ gender: gender === "unstated" ? null : gender as "male" | "female" })} /></div>
          </Card>
          <Card className="[&>div]:flex [&>div]:min-w-0 [&>div]:flex-col [&>div]:gap-4">
            <h2 className="text-section font-semibold">{t("specialties")}</h2>
            <div data-error-target="specialties"><Dropdown error={fieldError("specialties")} label={t("addListed")} options={SPECIALTY_CODES.map(code => ({ value: code, label: st(code), text: st(code) }))} value="" onChange={code => change({ specialties: [...value.specialties, { kind: "listed", code }] })} /></div>
            <Field label={t("custom")} value={custom} onChange={e => setCustom(e.target.value)} />
            <Button variant="ghost" onClick={() => { change({ specialties: [...value.specialties, { kind: "custom", label: custom }] }); setCustom(""); }}>{t("addCustom")}</Button>
            <ol className="flex min-w-0 flex-col gap-3">{value.specialties.map((entry,index) => <li key={index} className="flex min-w-0 flex-col gap-2 rounded-input border border-line p-3">
              <p className="break-words" dir="auto">{entry.kind === "listed" ? st(entry.code) : entry.label}</p>
              {entry.kind === "custom" ? <Field name={`specialty-${index}`} error={fieldError(`specialty-${index}`)} showError label={t("custom")} value={entry.label} onChange={e => change({ specialties: value.specialties.map((old,i) => i === index ? { ...old, kind: "custom", label: e.target.value } : old) })} /> : null}
              <div className="flex flex-wrap gap-2"><Button variant="ghost" size="md" disabled={index === 0} onClick={() => reorder(index, -1)}>{t("up")}</Button><Button variant="ghost" size="md" disabled={index === value.specialties.length-1} onClick={() => reorder(index, 1)}>{t("down")}</Button><Button variant="clayOutline" size="md" onClick={() => change({ specialties: value.specialties.filter((_,i) => i !== index) })}>{t("remove")}</Button></div>
            </li>)}</ol>
            {!value.specialties.length ? <p>{t("specialtiesEmpty")}</p> : null}
          </Card>
        </div>
        <Card className="[&>div]:flex [&>div]:min-w-0 [&>div]:flex-col [&>div]:gap-4">
          <h2 className="text-section font-semibold">{t("career")}</h2>
          {!value.career.length ? <p>{t("careerEmpty")}</p> : null}
          {value.career.map((entry,index) => {
            const open = openCareer.has(index) || errorCareerIndex === index;
            const key = entry.id ?? `new-${index}`;
            return open ? <fieldset key={key} className="flex min-w-0 flex-col gap-4 rounded-input border border-line p-3">
              <legend>{t(entry.kind)} <bdi dir="ltr">{index + 1}</bdi></legend>
              <Dropdown label={t("kind")} options={options(["education", "work"])} value={entry.kind} onChange={kind => change({ career: value.career.map((old,i) => i === index ? { ...old, kind: kind as "education" | "work" } : old) })} />
              {(["title", "institution", "startYear", "endYear"] as const).map(field => <Field key={field} name={`career-${index}-${field}`} error={fieldError(`career-${index}-${field}`)} showError label={t(field)} dir={field.endsWith("Year") ? "ltr" : "auto"} inputMode={field.endsWith("Year") ? "numeric" : "text"} value={entry[field] ?? ""} onChange={e => change({ career: value.career.map((old,i) => i === index ? { ...old, [field]: e.target.value } : old) })} />)}
              <Textarea name={`career-${index}-description`} error={fieldError(`career-${index}-description`)} dir="auto" label={t("description")} max={1000} counterText={(_count,max) => `${[...(entry.description ?? "")].length} / ${max}`} value={entry.description ?? ""} onChange={e => change({ career: value.career.map((old,i) => i === index ? { ...old, description: e.target.value } : old) })} />
              <div className="flex flex-wrap gap-2">
                <Button variant="ghost" size="md" disabled={index === 0} onClick={() => reorderCareer(index, -1)}>{t("up")}</Button>
                <Button variant="ghost" size="md" disabled={index === value.career.length-1} onClick={() => reorderCareer(index, 1)}>{t("down")}</Button>
                <Button variant="clayOutline" size="md" onClick={() => removeCareer(index)}>{t("remove")}</Button>
                <Button variant="ghost" size="md" onClick={() => toggleCareer(index)}>{t("doneEditing")}</Button>
              </div>
            </fieldset> : <div key={key} className="flex min-w-0 flex-col gap-2 rounded-input border border-line p-3">
              <p className="break-words font-semibold" dir="auto">{entry.title || t(entry.kind)}</p>
              <p className="break-words text-ink-2" dir="auto">{[entry.institution, (entry.startYear || entry.endYear) ? `${entry.startYear ?? ""}\u2013${entry.endYear ?? ""}` : ""].filter(Boolean).join(" \u00b7 ")}</p>
              <div className="flex flex-wrap gap-2">
                <Button variant="ghost" size="md" onClick={() => toggleCareer(index)}>{t("edit")}</Button>
                <Button variant="clayOutline" size="md" onClick={() => removeCareer(index)}>{t("remove")}</Button>
              </div>
            </div>;
          })}
          <Button variant="ghost" onClick={addCareer}>{t("addCareer")}</Button>
        </Card>
      </fieldset>
      <p className="text-ui text-ink-2">{t("licenceHelp")}</p>
    </form> : null}
    <Button variant="ghost" loading={busy} onClick={() => void refresh()}>{t("reload")}</Button>
  </div>;
}
