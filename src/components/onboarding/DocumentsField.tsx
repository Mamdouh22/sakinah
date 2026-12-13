"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Icon } from "@/components/ui/Icon";
import { shortenFileName } from "@/lib/file-name";
import { applyCodeKey } from "@/lib/onboarding/apply-codes";
import { waitLabel } from "@/lib/rate-limit/wait";
import { CERTIFICATES_MAX, validateFile } from "@/lib/validation";

/** What the form needs from this field: the upload ids to submit, and whether a file is still on its way. */
export type DocumentsValue = { identityId: string | null; certificateIds: string[]; busy: boolean };

type Item = { key: number; name: string; size: number; state: "uploading" | "ready" | "error"; uploadId?: string; error?: string };
type Kind = "identity" | "certificate";

type Props = {
  /** Minted by the form; every file of one submission carries it. */
  applicationId: string;
  onChange: (value: DocumentsValue) => void;
  identityError?: string;
  certificatesError?: string;
  disabled?: boolean;
  /** The update form: replaces the identity hint (the file is optional there) and the certificates heading. */
  identityHint?: string;
  certificatesLabel?: string;
  /** How many more certificates may be added (default: the most there can be). The update form passes what is left. */
  certificateSlots?: number;
};

const ACCEPT = "image/jpeg,image/png,application/pdf";

/**
 * G42: the list mode of the file field. One row per file with its name, size, state, a remove button and an inline error,
 * announced politely. Each file is sent in its own request to `/api/uploads` as soon as it is chosen (the form never
 * sends bytes), and the form keeps only the upload ids. The browser never talks to Supabase. The name is shown only
 * here, while choosing: the server never stores or returns it.
 */
export function DocumentsField({ applicationId, onChange, identityError, certificatesError, disabled = false, identityHint, certificatesLabel, certificateSlots = CERTIFICATES_MAX }: Props) {
  const tr = useTranslations();
  const [identity, setIdentity] = useState<Item | null>(null);
  const [certificates, setCertificates] = useState<Item[]>([]);
  const counter = useRef(0);

  useEffect(() => {
    const all = [...(identity ? [identity] : []), ...certificates];
    onChange({
      identityId: identity?.state === "ready" ? (identity.uploadId ?? null) : null,
      certificateIds: certificates.filter((c) => c.state === "ready" && c.uploadId).map((c) => c.uploadId as string),
      busy: all.some((item) => item.state === "uploading"),
    });
  }, [identity, certificates, onChange]);

  function messageFor(code: string, retryInMinutes?: number): string {
    if (code === "auth.paused") {
      const w = waitLabel(retryInMinutes ?? 60);
      return tr("auth.paused", { wait: w.key === "waitHour" ? tr("auth.waitHour") : tr("auth.waitMinutes", { minutes: w.minutes }) });
    }
    return tr(applyCodeKey(code) as never);
  }

  /** The answer for one file, as an item patch. A failed request keeps everything else the person typed. */
  async function send(file: File, kind: Kind): Promise<Pick<Item, "state" | "uploadId" | "error">> {
    // The same size rule the server applies, so an obviously bad file is refused before it is sent. The real type is the server's job.
    const early = validateFile({ sizeBytes: file.size, contentType: "image/jpeg" });
    if (!early.ok) return { state: "error", error: messageFor(early.code) };
    try {
      const body = new FormData();
      body.set("file", file);
      body.set("kind", kind);
      body.set("applicationId", applicationId);
      const response = await fetch("/api/uploads", { method: "POST", body });
      const result = (await response.json()) as { ok: true; uploadId: string } | { ok: false; code: string; retryInMinutes?: number };
      if (result.ok) return { state: "ready", uploadId: result.uploadId };
      return { state: "error", error: messageFor(result.code, result.retryInMinutes) };
    } catch {
      return { state: "error", error: messageFor("auth.genericError") };
    }
  }

  function choose(file: File | undefined, kind: Kind) {
    if (!file) return;
    const key = ++counter.current;
    const item: Item = { key, name: file.name, size: file.size, state: "uploading" };
    const settle = (patch: Pick<Item, "state" | "uploadId" | "error">) => {
      // The row may have been removed while it was uploading; then the answer is dropped.
      if (kind === "identity") setIdentity((current) => (current?.key === key ? { ...current, ...patch } : current));
      else setCertificates((current) => current.map((c) => (c.key === key ? { ...c, ...patch } : c)));
    };
    if (kind === "identity") setIdentity(item);
    else setCertificates((current) => [...current, item]);
    void send(file, kind).then(settle);
  }

  const remove = (item: Item, kind: Kind) => {
    if (kind === "identity") setIdentity(null);
    else setCertificates((current) => current.filter((c) => c.key !== item.key));
  };

  return (
    <div className="flex flex-col gap-5" data-testid="documents-field">
      <Group
        label={tr("apply.documents.identity")}
        hint={identityHint ?? tr("apply.documents.identityHint")}
        error={identityError}
        items={identity ? [identity] : []}
        kind="identity"
        canAdd={!identity}
        disabled={disabled}
        onPick={choose}
        onRemove={remove}
        chooseLabel={tr("apply.documents.choose")}
        rowLabel={() => tr("apply.documents.identity")}
      />
      <Group
        label={certificatesLabel ?? tr("apply.documents.certificates")}
        hint={tr("apply.documents.certificatesHint")}
        error={certificatesError}
        items={certificates}
        kind="certificate"
        canAdd={certificates.length < certificateSlots}
        disabled={disabled}
        onPick={choose}
        onRemove={remove}
        chooseLabel={certificates.length === 0 ? tr("apply.documents.choose") : tr("apply.documents.addAnother")}
        rowLabel={(index) => tr("apply.documents.certificateN", { number: index + 1 })}
      />
    </div>
  );
}

type GroupProps = {
  label: string;
  hint: string;
  error?: string;
  items: Item[];
  kind: Kind;
  canAdd: boolean;
  disabled: boolean;
  chooseLabel: string;
  rowLabel: (index: number) => string;
  onPick: (file: File | undefined, kind: Kind) => void;
  onRemove: (item: Item, kind: Kind) => void;
};

function Group({ label, hint, error, items, kind, canAdd, disabled, chooseLabel, rowLabel, onPick, onRemove }: GroupProps) {
  const t = useTranslations("apply.documents");
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const size = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} ${t("units.kb")}` : `${(bytes / (1024 * 1024)).toFixed(1)} ${t("units.mb")}`);
  const stateLabel = { uploading: t("uploading"), ready: t("ready"), error: t("failed") };

  return (
    <div className="flex flex-col gap-1.5">
      <span id={`${id}-label`} className="text-ui font-medium text-ink">
        {label}
      </span>
      <div className={`flex flex-col gap-3 rounded-input border border-dashed bg-white p-4 ${error ? "border-clay-deep" : "border-field"}`}>
        <ul aria-live="polite" aria-labelledby={`${id}-label`} className="m-0 flex list-none flex-col gap-2 p-0">
          {items.map((item, index) => (
            <li key={item.key} data-state={item.state} className="flex flex-col gap-1">
              <div className="flex min-h-touch flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <span className="flex min-w-0 items-center gap-2">
                  <Icon name={item.state === "error" ? "error" : "description"} className={`shrink-0 ${item.state === "error" ? "text-clay-deep" : "text-ink-3"}`} />
                  <span className="min-w-0 text-ui text-ink">
                    <span className="sr-only">{`${rowLabel(index)}, ${item.name}`}</span>
                    <span dir="ltr" aria-hidden="true" title={item.name} className="inline-block">
                      {shortenFileName(item.name)}
                    </span>
                    <span className="ms-2 text-caption text-ink-3" dir="ltr">
                      {size(item.size)}
                    </span>
                  </span>
                </span>
                <span className="flex items-center gap-2">
                  <span className={`text-caption ${item.state === "error" ? "text-clay-deep" : "text-ink-3"}`}>{stateLabel[item.state]}</span>
                  <button type="button" disabled={disabled} onClick={() => onRemove(item, kind)} className="focus-ring inline-flex min-h-touch shrink-0 items-center gap-1 rounded-pill px-3 text-ui text-clay-deep">
                    <Icon name="close" />
                    {t("remove")}
                  </button>
                </span>
              </div>
              {item.error ? (
                <p role="alert" className="m-0 text-caption text-clay-deep">
                  {item.error}
                </p>
              ) : null}
            </li>
          ))}
        </ul>
        {canAdd ? (
          <label
            className={`inline-flex min-h-touch items-center justify-center gap-2 self-start rounded-pill border border-field bg-white px-5 text-ui font-medium text-deep focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-primary ${disabled ? "cursor-not-allowed text-ink-3" : "cursor-pointer hover:bg-sand"}`}
          >
            <Icon name="upload" />
            {chooseLabel}
            <input
              ref={input}
              type="file"
              accept={ACCEPT}
              disabled={disabled}
              aria-labelledby={`${id}-label`}
              aria-describedby={`${id}-hint`}
              data-kind={kind}
              onChange={(e) => {
                onPick(e.target.files?.[0], kind);
                // So the same file can be chosen again after it was removed.
                if (input.current) input.current.value = "";
              }}
              className="sr-only"
            />
          </label>
        ) : null}
        <p id={`${id}-hint`} className="m-0 text-caption text-ink-3">
          {hint}
        </p>
      </div>
      {error ? <p className="m-0 text-caption text-clay-deep">{error}</p> : null}
    </div>
  );
}
