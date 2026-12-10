/**
 * Shortens a long file name in the middle and keeps the extension, so
 * "scan-of-the-receipt-from-the-bank-app-2026-12-09.final.png" becomes "scan-of-the-rec…2-09.final.png"
 * rather than breaking mid-name. Names that fit are returned unchanged.
 */
export function shortenFileName(name: string, max = 28): string {
  if (name.length <= max) return name;
  const dot = name.lastIndexOf(".");
  // a leading dot (".env") or no dot at all means there is no extension to keep
  const ext = dot > 0 && name.length - dot <= 8 ? name.slice(dot) : "";
  const base = ext ? name.slice(0, dot) : name;
  const tail = 4; // last characters of the base name, kept next to the extension
  const head = Math.max(1, max - ext.length - tail - 1);
  if (base.length <= head + tail) return name;
  return `${base.slice(0, head)}…${base.slice(base.length - tail)}${ext}`;
}
