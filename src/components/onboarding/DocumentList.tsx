import { useTranslations } from "next-intl";
import { Icon } from "@/components/ui/Icon";

export type DocumentRow = { id: string; kind: "identity" | "certificate"; contentType: string; sizeBytes: number };

const TYPE_KEYS = ["image/jpeg", "image/png", "application/pdf"] as const;

/**
 * G48: each document is a row with its kind, type, size and an "Open" text link. The link goes to our own route
 * (`/api/documents/<id>`), which answers with a 60-second address, and opens in a new tab with `rel="noopener noreferrer"`.
 * There is no inline preview: a preview would put the short-lived address into the page. The names of the files are not
 * stored, so the label is "Identity document" or "Certificate n". `replaced` marks a row of the admin's history only;
 * the applicant's pages never pass it. A row can carry an extra control, such as the update form's "Remove".
 */
export function DocumentList({
  documents,
  replacedIds = [],
  renderExtra,
}: {
  documents: DocumentRow[];
  replacedIds?: string[];
  renderExtra?: (document: DocumentRow) => React.ReactNode;
}) {
  const t = useTranslations("application.documents");
  const size = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} ${t("units.kb")}` : `${(bytes / (1024 * 1024)).toFixed(1)} ${t("units.mb")}`);
  let certificate = 0;
  return (
    <ul className="m-0 flex list-none flex-col gap-2 p-0" data-testid="document-list">
      {documents.map((document) => {
        const label = document.kind === "identity" ? t("identity") : t("certificateN", { number: ++certificate });
        const type = (TYPE_KEYS as readonly string[]).includes(document.contentType) ? t(`types.${document.contentType}` as never) : document.contentType;
        const replaced = replacedIds.includes(document.id);
        return (
          <li key={document.id} data-kind={document.kind} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-input border border-line bg-white px-4">
            <span className="flex min-h-touch min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5 py-1">
              <Icon name="description" className="shrink-0 text-ink-3" />
              <span className="text-ui font-medium text-ink">{label}</span>
              <span className="text-caption text-ink-3">
                {type} <span dir="ltr">{size(document.sizeBytes)}</span>
              </span>
              {replaced ? <span className="rounded-pill bg-idle-bg px-2 text-caption text-idle-fg">{t("replaced")}</span> : null}
            </span>
            <span className="flex items-center gap-2">
              <a
                href={`/api/documents/${document.id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="focus-ring inline-flex min-h-touch min-w-touch items-center justify-center rounded-pill px-2 text-ui font-medium text-primary underline"
              >
                {t("open")}
                <span className="sr-only"> {`${label}, ${t("openHint")}`}</span>
              </a>
              {renderExtra ? renderExtra(document) : null}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
