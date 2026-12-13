/** Reading a request field by field: anything of the wrong shape counts as empty, and fields nobody asked for are never looked at. */
export const text = (value: unknown): string => (typeof value === "string" ? value : "");

export function textList(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((v): v is string => typeof v === "string");
  return typeof value === "string" && value !== "" ? value.split(",") : [];
}
