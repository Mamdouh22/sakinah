"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import type { Locale } from "@/i18n/routing";
import { formatMoney } from "@/lib/money";
import { formatDate, formatTime, formatTimeRange } from "@/lib/time";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Checkbox } from "@/components/ui/Checkbox";
import { Dialog } from "@/components/ui/Dialog";
import { Dropdown, type DropdownOption } from "@/components/ui/Dropdown";
import { Field } from "@/components/ui/Field";
import { FileUpload } from "@/components/ui/FileUpload";
import { Ltr } from "@/components/ui/Ltr";
import { Radio, RadioGroup } from "@/components/ui/Radio";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { StatusPill, type PillStatus } from "@/components/ui/StatusPill";
import { Stepper } from "@/components/ui/Stepper";
import { Table } from "@/components/ui/Table";
import { Textarea } from "@/components/ui/Textarea";
import { Toggle } from "@/components/ui/Toggle";
import { WeekStrip } from "@/components/ui/WeekStrip";
import { LanguageSwitcher } from "@/components/shell/LanguageSwitcher";
import { CheckRow } from "@/components/auth/CheckRow";
import { FormAlert } from "@/components/auth/FormAlert";
import { IdentifierField } from "@/components/auth/IdentifierField";
import { PasswordField } from "@/components/auth/PasswordField";
import { DirectionFrame } from "./DirectionFrame";
import { PriceField } from "./PriceField";
import { ValidatedField } from "./ValidatedField";
import { Section, State, StateGrid } from "./Section";

/** A fixed moment so the week strip looks the same on every run: Wednesday 9 December 2026. */
const NOW = "2026-12-09T09:00:00Z";
const STATUSES: PillStatus[] = ["awaiting", "review", "confirmed", "mismatch", "expired", "cancelled", "completed"];

export function GalleryContent({ locale }: { locale: Locale }) {
  const t = useTranslations("gallery");
  const u = useTranslations("ui");
  const v = useTranslations("validation");
  const [dialog, setDialog] = useState<null | "open" | "destructive" | "scrolling">(null);

  const cap = {
    default: t("states.default"), hover: t("states.hover"), focus: t("states.focus"), disabled: t("states.disabled"),
    loading: t("states.loading"), longLabel: t("states.longLabel"), filled: t("states.filled"), error: t("states.error"),
    closed: t("states.closed"), open: t("states.open"), selected: t("states.selected"), longList: t("states.longList"),
    empty: t("states.empty"), longOption: t("states.longOption"), unchecked: t("states.unchecked"), checked: t("states.checked"),
    off: t("states.off"), on: t("states.on"), nearLimit: t("states.nearLimit"), atLimit: t("states.atLimit"),
    withDestructive: t("states.withDestructive"), scrolling: t("states.scrolling"), horizontal: t("states.horizontal"),
    vertical: t("states.vertical"), twoOptions: t("states.twoOptions"), threeOptions: t("states.threeOptions"),
    allStatuses: t("states.allStatuses"), allTones: t("states.allTones"), white: t("states.white"), info: t("states.info"),
    hero: t("states.hero"), success: t("states.success"), warning: t("states.warning"), blocking: t("states.blocking"),
    withAction: t("states.withAction"), cannotDismiss: t("states.cannotDismiss"), responsive: t("states.responsive"),
    money: t("states.money"), priceField: t("states.priceField"), time: t("states.time"),
    email: t("states.email"), mobile: t("states.mobile"), loginIdentifier: t("states.loginIdentifier"), password: t("states.password"),
    shown: t("states.shown"), paused: t("states.paused"), unconfirmed: t("states.unconfirmed"), alreadyRegistered: t("states.alreadyRegistered"),
    linkInvalid: t("states.linkInvalid"), sessionEnded: t("states.sessionEnded"), passwordSaved: t("states.passwordSaved"),
    emailConfirmed: t("states.emailConfirmed"), checkEmail: t("states.checkEmail"), terms: t("states.terms"),
    firstWeek: t("states.firstWeek"), forcedLtr: t("states.forcedLtr"), forcedRtl: t("states.forcedRtl"),
  };
  const title = {
    button: t("sections.button"), field: t("sections.field"), dropdown: t("sections.dropdown"), checkbox: t("sections.checkbox"),
    radio: t("sections.radio"), toggle: t("sections.toggle"), textarea: t("sections.textarea"), fileUpload: t("sections.fileUpload"),
    dialog: t("sections.dialog"), stepper: t("sections.stepper"), segmented: t("sections.segmented"), statusPill: t("sections.statusPill"),
    validation: t("sections.validation"), moneyTime: t("sections.moneyTime"), card: t("sections.card"), alert: t("sections.alert"), table: t("sections.table"), weekStrip: t("sections.weekStrip"), mirror: t("sections.mirror"),
    passwordField: t("sections.passwordField"), identifierField: t("sections.identifierField"), formAlert: t("sections.formAlert"), checkRow: t("sections.checkRow"),
  };
  const status: Record<PillStatus, string> = {
    awaiting: u("status.awaiting"), review: u("status.review"), confirmed: u("status.confirmed"), mismatch: u("status.mismatch"),
    expired: u("status.expired"), cancelled: u("status.cancelled"), completed: u("status.completed"),
  };

  const minutes: DropdownOption[] = [
    { value: "45", label: t("sample.minutes45"), text: t("sample.minutes45") },
    { value: "60", label: t("sample.minutes60"), text: t("sample.minutes60") },
    { value: "90", label: t("sample.minutes90"), text: t("sample.minutes90") },
  ];
  const many: DropdownOption[] = Array.from({ length: 12 }, (_, i) => {
    const label = t("sample.optionN", { n: i + 1 });
    return { value: String(i + 1), label, text: label };
  });
  const longOne: DropdownOption[] = [{ value: "long", label: t("sample.longOption"), text: t("sample.longOption") }, ...minutes];
  const counter = (count: number, max: number) => u("counter", { count, max });
  const file = { name: "scan-of-the-receipt-from-the-bank-app-2026-12-09.png", size: 184320 };
  const fileProps = {
    label: t("sample.fileLabel"), hint: t("sample.fileHint"), chooseLabel: u("chooseFile"), removeLabel: u("removeFile"),
    errorTooLarge: u("fileTooLarge"), errorWrongType: u("fileWrongType"), accept: "image/png,image/jpeg", maxBytes: 5 * 1024 * 1024,
  };
  const steps = (current: number) =>
    [t("sample.step1"), t("sample.step2"), t("sample.step3")].map((label, i) => ({
      label,
      state: (i < current ? "done" : i === current ? "current" : "upcoming") as "done" | "current" | "upcoming",
    }));
  const weekLabels = {
    prev: u("prevWeek"), next: u("nextWeek"), full: u("dayFull"), off: u("dayOff"), today: u("today"),
    slots: (count: number) => u("slots", { count }), region: u("weekRegion"),
  };
  const dayInfo = (d: { key: string }) =>
    d.key === "2026-12-11" ? { state: "full" as const } : d.key === "2026-12-12" ? { state: "off" as const } : { state: "open" as const, slots: 3 };
  const week = (
    <WeekStrip locale={locale} now={NOW} selected="2026-12-10" dayInfo={dayInfo} labels={weekLabels} />
  );
  const time = (iso: string) => <Ltr>{formatTime(iso, locale)}</Ltr>;
  const mirrored = (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-3">
        <Button icon="arrow_forward">{t("sample.forward")}</Button>
        <Button variant="ghost" icon="arrow_back">{t("sample.back")}</Button>
      </div>
      {week}
    </div>
  );

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-10 px-4 py-8 md:px-8">
      <header className="flex flex-col gap-2">
        <div className="self-end"><LanguageSwitcher /></div>
        <h1 className="text-display">{t("title")}</h1>
        <p className="text-body text-ink-2">{t("intro")}</p>
      </header>

      <Section id="button" title={title.button}>
        <StateGrid>
          <State id="button:default" caption={cap.default}><Button>{t("sample.primary")}</Button></State>
          <State id="button:hover" caption={cap.hover}><Button forceState="hover" variant="ghost">{t("sample.ghost")}</Button></State>
          <State id="button:focus" caption={cap.focus}><Button forceState="focus" variant="clayOutline">{t("sample.clayOutline")}</Button></State>
          <State id="button:disabled" caption={cap.disabled}><Button disabled variant="clayFilled">{t("sample.clayFilled")}</Button></State>
          <State id="button:loading" caption={cap.loading}><Button loading>{t("sample.primary")}</Button></State>
          <State id="button:longLabel" caption={cap.longLabel}><Button size="md" className="w-full">{t("sample.longButton")}</Button></State>
        </StateGrid>
      </Section>

      <Section id="field" title={title.field}>
        <StateGrid>
          <State id="field:default" caption={cap.default}><Field label={t("sample.fieldLabel")} hint={t("sample.fieldHint")} /></State>
          <State id="field:focus" caption={cap.focus}><Field label={t("sample.fieldLabel")} forceState="focus" /></State>
          <State id="field:filled" caption={cap.filled}><Field label={t("sample.fieldLabel")} defaultValue={t("sample.fieldValue")} dir="ltr" /></State>
          <State id="field:error" caption={cap.error}><Field label={t("sample.fieldLabel")} error={t("sample.fieldError")} showError required /></State>
          <State id="field:disabled" caption={cap.disabled}><Field label={t("sample.fieldLabel")} disabled /></State>
        </StateGrid>
      </Section>

      <Section id="dropdown" title={title.dropdown}>
        <StateGrid>
          <State id="dropdown:closed" caption={cap.closed}><Dropdown label={t("sample.dropdownLabel")} options={minutes} placeholder={t("sample.dropdownPlaceholder")} /></State>
          <State id="dropdown:open" caption={cap.open}><div className="min-h-56"><Dropdown label={t("sample.dropdownLabel")} options={minutes} forceOpen /></div></State>
          <State id="dropdown:selected" caption={cap.selected}><Dropdown label={t("sample.dropdownLabel")} options={minutes} value="60" /></State>
          <State id="dropdown:error" caption={cap.error}><Dropdown label={t("sample.dropdownLabel")} options={minutes} error={v("required")} placeholder={t("sample.dropdownPlaceholder")} /></State>
          <State id="dropdown:disabled" caption={cap.disabled}><Dropdown label={t("sample.dropdownLabel")} options={minutes} disabled placeholder={t("sample.dropdownPlaceholder")} /></State>
          <State id="dropdown:longList" caption={cap.longList}><div className="min-h-72"><Dropdown label={t("sample.dropdownLabel")} options={many} forceOpen /></div></State>
          <State id="dropdown:empty" caption={cap.empty}><div className="min-h-32"><Dropdown label={t("sample.dropdownLabel")} options={[]} emptyLabel={t("sample.dropdownEmpty")} forceOpen /></div></State>
          <State id="dropdown:longOption" caption={cap.longOption}><div className="min-h-72"><Dropdown label={t("sample.dropdownLabel")} options={longOne} value="long" forceOpen /></div></State>
        </StateGrid>
      </Section>

      <Section id="checkbox" title={title.checkbox}>
        <StateGrid>
          <State id="checkbox:unchecked" caption={cap.unchecked}><Checkbox label={t("sample.checkboxLabel")} /></State>
          <State id="checkbox:checked" caption={cap.checked}><Checkbox label={t("sample.checkboxLabel")} defaultChecked /></State>
          <State id="checkbox:focus" caption={cap.focus}><Checkbox label={t("sample.checkboxLabel")} forceFocus /></State>
          <State id="checkbox:disabled" caption={cap.disabled}><Checkbox label={t("sample.checkboxLabel")} disabled /></State>
          <State id="checkbox:error" caption={cap.error}><Checkbox label={t("sample.checkboxLabel")} error={v("required")} /></State>
        </StateGrid>
      </Section>

      <Section id="radio" title={title.radio}>
        <StateGrid>
          <State id="radio:unchecked" caption={cap.unchecked}>
            <RadioGroup legend={t("sample.radioLegend")}>
              <Radio name="g-pay-a" label={t("sample.radioBank")} />
              <Radio name="g-pay-a" label={t("sample.radioWallet")} />
            </RadioGroup>
          </State>
          <State id="radio:checked" caption={cap.checked}>
            <RadioGroup legend={t("sample.radioLegend")}>
              <Radio name="g-pay-b" label={t("sample.radioBank")} defaultChecked />
              <Radio name="g-pay-b" label={t("sample.radioWallet")} />
            </RadioGroup>
          </State>
          <State id="radio:focus" caption={cap.focus}><Radio name="g-pay-c" label={t("sample.radioBank")} forceFocus /></State>
          <State id="radio:disabled" caption={cap.disabled}><Radio name="g-pay-d" label={t("sample.radioBank")} disabled /></State>
          <State id="radio:error" caption={cap.error}>
            <RadioGroup legend={t("sample.radioLegend")} error={v("required")}>
              <Radio name="g-pay-e" label={t("sample.radioBank")} error />
              <Radio name="g-pay-e" label={t("sample.radioWallet")} error />
            </RadioGroup>
          </State>
        </StateGrid>
      </Section>

      <Section id="toggle" title={title.toggle}>
        <StateGrid>
          <State id="toggle:off" caption={cap.off}><Toggle label={t("sample.toggleLabel")} onLabel={u("on")} offLabel={u("off")} /></State>
          <State id="toggle:on" caption={cap.on}><Toggle label={t("sample.toggleLabel")} onLabel={u("on")} offLabel={u("off")} checked /></State>
          <State id="toggle:focus" caption={cap.focus}><Toggle label={t("sample.toggleLabel")} onLabel={u("on")} offLabel={u("off")} forceFocus /></State>
          <State id="toggle:disabled" caption={cap.disabled}><Toggle label={t("sample.toggleLabel")} onLabel={u("on")} offLabel={u("off")} disabled /></State>
        </StateGrid>
      </Section>

      <Section id="textarea" title={title.textarea}>
        <StateGrid>
          <State id="textarea:default" caption={cap.default}><Textarea label={t("sample.textareaLabel")} hint={t("sample.textareaHint")} max={120} counterText={counter} /></State>
          <State id="textarea:nearLimit" caption={cap.nearLimit}><Textarea label={t("sample.textareaLabel")} max={80} counterText={counter} defaultValue={t("sample.textareaLong").slice(0, 70)} /></State>
          <State id="textarea:atLimit" caption={cap.atLimit}><Textarea label={t("sample.textareaLabel")} max={40} counterText={counter} defaultValue={t("sample.textareaLong").slice(0, 40)} /></State>
          <State id="textarea:error" caption={cap.error}><Textarea label={t("sample.textareaLabel")} max={120} counterText={counter} error={v("required")} /></State>
        </StateGrid>
      </Section>

      <Section id="fileUpload" title={title.fileUpload}>
        <StateGrid>
          <State id="fileUpload:empty" caption={cap.empty}><FileUpload {...fileProps} /></State>
          <State id="fileUpload:selected" caption={cap.selected}><FileUpload {...fileProps} initialFile={file} /></State>
          <State id="fileUpload:error" caption={cap.error}><FileUpload {...fileProps} error={u("fileTooLarge")} /></State>
          <State id="fileUpload:disabled" caption={cap.disabled}><FileUpload {...fileProps} disabled /></State>
        </StateGrid>
      </Section>

      <Section id="dialog" title={title.dialog}>
        <StateGrid>
          <State id="dialog:open" caption={cap.open}><Button variant="ghost" size="md" onClick={() => setDialog("open")}>{t("sample.dialogOpen")}</Button></State>
          <State id="dialog:withDestructive" caption={cap.withDestructive}><Button variant="ghost" size="md" onClick={() => setDialog("destructive")}>{t("sample.dialogOpen")}</Button></State>
          <State id="dialog:scrolling" caption={cap.scrolling}><Button variant="ghost" size="md" onClick={() => setDialog("scrolling")}>{t("sample.dialogOpen")}</Button></State>
        </StateGrid>
        <Dialog
          open={dialog !== null}
          onClose={() => setDialog(null)}
          title={t("sample.dialogTitle")}
          destructive={dialog === "destructive" ? <Button variant="clayOutline" size="md">{t("sample.clayOutline")}</Button> : undefined}
          actions={
            <>
              <Button variant="ghost" size="md" onClick={() => setDialog(null)}>{t("sample.dialogBack")}</Button>
              <Button size="md" onClick={() => setDialog(null)}>{t("sample.dialogSave")}</Button>
            </>
          }
        >
          <p>{dialog === "scrolling" ? Array.from({ length: 12 }, () => t("sample.dialogLong")).join(" ") : t("sample.dialogBody")}</p>
        </Dialog>
      </Section>

      <Section id="stepper" title={title.stepper}>
        <StateGrid>
          <State id="stepper:horizontal" caption={cap.horizontal} wide><Stepper layout="horizontal" label={t("sample.stepperLabel")} steps={steps(1)} /></State>
          <State id="stepper:vertical" caption={cap.vertical}><div className="flex flex-col"><Stepper layout="vertical" label={t("sample.stepperLabel")} steps={steps(2)} /></div></State>
        </StateGrid>
      </Section>

      <Section id="segmented" title={title.segmented}>
        <StateGrid>
          <State id="segmented:twoOptions" caption={cap.twoOptions}>
            <SegmentedControl label={t("sample.segmentedLabel")} options={[{ value: "up", label: t("sample.segUpcoming") }, { value: "past", label: t("sample.segPast") }]} />
          </State>
          <State id="segmented:threeOptions" caption={cap.threeOptions}>
            <SegmentedControl label={t("sample.segmentedLabel")} options={[{ value: "all", label: t("sample.segAll") }, { value: "up", label: t("sample.segUpcoming") }, { value: "past", label: t("sample.segPast") }]} />
          </State>
          <State id="segmented:disabled" caption={cap.disabled}>
            <SegmentedControl disabled label={t("sample.segmentedLabel")} options={[{ value: "up", label: t("sample.segUpcoming") }, { value: "past", label: t("sample.segPast") }]} />
          </State>
        </StateGrid>
      </Section>

      <Section id="statusPill" title={title.statusPill}>
        <StateGrid>
          <State id="statusPill:allStatuses" caption={cap.allStatuses} wide>
            <div className="flex flex-wrap items-center gap-2">
              {STATUSES.map((s) => <StatusPill key={s} status={s} label={status[s]} />)}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {STATUSES.map((s) => <StatusPill key={s} status={s} size={34} label={status[s]} />)}
            </div>
          </State>
          <State id="statusPill:allTones" caption={cap.allTones}>
            <div className="flex flex-wrap items-center gap-2">
              <StatusPill tone="neutral" label={status.cancelled} />
              <StatusPill tone="ok" label={status.confirmed} />
              <StatusPill tone="warn" label={status.review} />
              <StatusPill tone="bad" label={status.mismatch} />
            </div>
          </State>
          <State id="statusPill:longLabel" caption={cap.longLabel}><StatusPill status="awaiting" label={t("sample.pillLong")} /></State>
        </StateGrid>
      </Section>

      <Section id="card" title={title.card}>
        <StateGrid>
          <State id="card:white" caption={cap.white}><Card tone="white" title={t("sample.cardTitle")}>{t("sample.cardBody")}</Card></State>
          <State id="card:info" caption={cap.info}><Card tone="info" title={t("sample.cardTitle")}>{t("sample.cardBody")}</Card></State>
          <State id="card:hero" caption={cap.hero}><Card tone="hero" title={t("sample.cardTitle")}>{t("sample.cardBody")}</Card></State>
        </StateGrid>
      </Section>

      <Section id="alert" title={title.alert}>
        <StateGrid>
          <State id="alert:success" caption={cap.success}><Alert tone="success" title={t("sample.successTitle")} dismissible dismissLabel={u("close")}>{t("sample.successText")}</Alert></State>
          <State id="alert:info" caption={cap.info}><Alert tone="info" title={t("sample.infoTitle")}>{t("sample.infoText")}</Alert></State>
          <State id="alert:warning" caption={cap.warning}><Alert tone="warning" title={t("sample.warningTitle")}>{t("sample.warningText")}</Alert></State>
          <State id="alert:blocking" caption={cap.blocking}><Alert tone="blocking" title={t("sample.blockingTitle")}>{t("sample.blockingText")}</Alert></State>
          <State id="alert:withAction" caption={cap.withAction}><Alert tone="warning" title={t("sample.warningTitle")} action={{ label: t("sample.actionLabel") }}>{t("sample.warningText")}</Alert></State>
          <State id="alert:cannotDismiss" caption={cap.cannotDismiss}><Alert tone="blocking" dismissible dismissLabel={u("close")} title={t("sample.blockingTitle")} action={{ label: t("sample.payAction") }}>{t("sample.blockingText")}</Alert></State>
        </StateGrid>
      </Section>

      <Section id="validation" title={title.validation}>
        <StateGrid>
          <State id="validation:email" caption={cap.email}><ValidatedField rule="email" type="email" ltr autoComplete="email" label={t("sample.emailLabel")} /></State>
          <State id="validation:mobile" caption={cap.mobile}><ValidatedField rule="mobile" type="tel" ltr autoComplete="tel" label={t("sample.mobileLabel")} hint={t("sample.mobileHint")} /></State>
          <State id="validation:loginIdentifier" caption={cap.loginIdentifier}><ValidatedField rule="loginIdentifier" ltr autoComplete="username" label={t("sample.fieldLabel")} /></State>
          <State id="validation:password" caption={cap.password}><ValidatedField rule="password" type="password" ltr autoComplete="new-password" label={t("sample.passwordLabel")} hint={t("sample.passwordHint")} /></State>
        </StateGrid>
      </Section>

      <Section id="passwordField" title={title.passwordField}>
        <StateGrid>
          <State id="passwordField:default" caption={cap.default}><PasswordField name="gallery-password" autoComplete="new-password" /></State>
          <State id="passwordField:shown" caption={cap.shown}><PasswordField name="gallery-password-shown" autoComplete="new-password" defaultValue="Sakinah2026" /></State>
          <State id="passwordField:error" caption={cap.error}><PasswordField name="gallery-password-error" autoComplete="new-password" error={v("password.needsLetterAndDigit")} showError defaultValue="sakinahsakinah" /></State>
        </StateGrid>
      </Section>

      <Section id="identifierField" title={title.identifierField}>
        <StateGrid>
          <State id="identifierField:default" caption={cap.default}><IdentifierField name="gallery-identifier" /></State>
          <State id="identifierField:filled" caption={cap.filled}><IdentifierField name="gallery-identifier-filled" defaultValue="name@example.com" /></State>
          <State id="identifierField:error" caption={cap.error}><IdentifierField name="gallery-identifier-error" defaultValue="name@" showError /></State>
        </StateGrid>
      </Section>

      <Section id="formAlert" title={title.formAlert}>
        <StateGrid>
          <State id="formAlert:paused" caption={cap.paused}><FormAlert state="paused" retryInMinutes={15} /></State>
          <State id="formAlert:unconfirmed" caption={cap.unconfirmed}><FormAlert state="unconfirmed" onResend={() => {}} /></State>
          <State id="formAlert:alreadyRegistered" caption={cap.alreadyRegistered}><FormAlert state="alreadyRegistered" taken="email" onResend={() => {}} /></State>
          <State id="formAlert:linkInvalid" caption={cap.linkInvalid}><FormAlert state="linkInvalid" onNewLink={() => {}} /></State>
          <State id="formAlert:sessionEnded" caption={cap.sessionEnded}><FormAlert state="sessionEnded" /></State>
          <State id="formAlert:passwordSaved" caption={cap.passwordSaved}><FormAlert state="passwordSaved" /></State>
          <State id="formAlert:emailConfirmed" caption={cap.emailConfirmed}><FormAlert state="emailConfirmed" /></State>
          <State id="formAlert:checkEmail" caption={cap.checkEmail}><FormAlert state="checkEmail" email="name@example.com" /></State>
        </StateGrid>
      </Section>

      <Section id="checkRow" title={title.checkRow}>
        <StateGrid>
          <State id="checkRow:unchecked" caption={cap.unchecked}><CheckRow phrase="staySignedIn" name="gallery-stay" /></State>
          <State id="checkRow:checked" caption={cap.checked}><CheckRow phrase="staySignedIn" name="gallery-stay-checked" defaultChecked /></State>
          <State id="checkRow:terms" caption={cap.terms}><CheckRow phrase="acceptTerms" name="gallery-terms" links={{ terms: "/terms", privacy: "/privacy" }} /></State>
          <State id="checkRow:error" caption={cap.error}><CheckRow phrase="acceptTerms" name="gallery-terms-error" links={{ terms: "/terms", privacy: "/privacy" }} error={v("terms.required")} /></State>
        </StateGrid>
      </Section>

      <Section id="moneyTime" title={title.moneyTime}>
        <StateGrid>
          <State id="moneyTime:money" caption={cap.money}>
            <ul className="m-0 flex list-none flex-col gap-1 p-0" data-testid="money-list">
              {[0, 13500, 13550, 125000000].map((p) => <li key={p} data-piastres={p}>{formatMoney(p, locale, t("sample.currencyLabel"))}</li>)}
            </ul>
          </State>
          <State id="moneyTime:priceField" caption={cap.priceField}>
            <PriceField locale={locale} label={t("sample.priceLabel")} hint={t("sample.priceHint")} error={t("sample.priceError")} initial={13500} currencyLabel={t("sample.currencyCompactLabel")} />
          </State>
          <State id="moneyTime:time" caption={cap.time}>
            <p className="m-0 mb-2">{t("sample.dateLabel")}: {formatDate("2026-12-10T08:00:00Z", locale)}</p>
            <p className="m-0 mb-2" data-testid="time-range">{t("sample.colTime")}: <Ltr>{formatTimeRange("2026-12-10T08:00:00Z", "2026-12-10T08:50:00Z", locale)}</Ltr></p>
            <p className="m-0" data-testid="deadline">{t.rich("sample.deadline", { time: formatTime("2026-12-10T20:00:00Z", locale), ltr: (chunks) => <Ltr>{chunks}</Ltr> })}</p>
          </State>
        </StateGrid>
      </Section>

      <Section id="table" title={title.table}>
        <StateGrid>
          <State id="table:responsive" caption={cap.responsive} wide>
            <Table
              caption={t("sample.tableCaption")}
              columns={[
                { key: "s", header: t("sample.colSession") },
                { key: "t", header: t("sample.colTime") },
                { key: "st", header: t("sample.colStatus") },
                { key: "a", header: t("sample.colAmount"), numeric: true },
              ]}
              rows={[
                { id: "1", cells: { s: t("sample.rowOne"), t: time("2026-12-10T09:00:00Z"), st: <StatusPill status="confirmed" label={status.confirmed} />, a: formatMoney(13500, locale, t("sample.currencyLabel")) } },
                { id: "2", cells: { s: t("sample.rowTwo"), t: time("2026-12-13T14:30:00Z"), st: <StatusPill status="awaiting" label={status.awaiting} />, a: formatMoney(25050, locale, t("sample.currencyLabel")) } },
              ]}
            />
          </State>
        </StateGrid>
      </Section>

      <Section id="weekStrip" title={title.weekStrip}>
        <StateGrid>
          <State id="weekStrip:firstWeek" caption={cap.firstWeek} wide>{week}</State>
        </StateGrid>
      </Section>

      <Section id="mirror" title={title.mirror}>
        <StateGrid>
          <State id="mirror:forcedLtr" caption={cap.forcedLtr} wide><DirectionFrame dir="ltr">{mirrored}</DirectionFrame></State>
          <State id="mirror:forcedRtl" caption={cap.forcedRtl} wide><DirectionFrame dir="rtl">{mirrored}</DirectionFrame></State>
        </StateGrid>
      </Section>
    </main>
  );
}
