// Fails the build on missing, empty, mismatched or (in this slice's namespaces) unused translation keys.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

/**
 * Namespaces owned by this slice. The unused-key rule applies only to them: later slices add their
 * own namespaces, which are still checked for presence, emptiness and placeholders, but never
 * reported as unused.
 */
export const OWNED_NAMESPACES = ["common", "shell", "nav", "ui", "gallery", "validation"];

const ARABIC_INDIC = /[٠-٩۰-۹]/;

export function flatten(obj, prefix = "", out = new Map()) {
  for (const [k, v] of Object.entries(obj ?? {})) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object") flatten(v, key, out);
    else out.set(key, String(v));
  }
  return out;
}

const variables = (s) => new Set([...s.matchAll(/\{\s*(\w+)\s*[,}]/g)].map((m) => m[1]));

export function usageOf(text) {
  const namespaces = [...text.matchAll(/\b(?:useTranslations|getTranslations)\(\s*(?:\{\s*namespace:\s*)?['"]([\w.]+)['"]/g)].map((m) => m[1]);
  namespaces.push(...[...text.matchAll(/i18n-namespace:\s*([\w.]+)/g)].map((m) => m[1]));
  const direct = [...text.matchAll(/(?<![\w.])t(?:\.rich|\.raw|\.markup)?\(\s*['"]([^'"]+)['"]/g)].map((m) => m[1]);
  const literals = [...text.matchAll(/['"`]([\w.-]+)['"`]/g)].map((m) => m[1]);
  return { namespaces, direct, literals };
}

export function analyse({ ar, en, files, owned = OWNED_NAMESPACES }) {
  const errors = [];
  const A = flatten(ar);
  const E = flatten(en);
  for (const k of A.keys()) if (!E.has(k)) errors.push(`missing in en: ${k}`);
  for (const k of E.keys()) if (!A.has(k)) errors.push(`missing in ar: ${k}`);
  for (const [lang, map] of [["ar", A], ["en", E]]) {
    for (const [k, v] of map) {
      if (v.trim() === "") errors.push(`empty value in ${lang}: ${k}`);
      if (ARABIC_INDIC.test(v)) errors.push(`Arabic-Indic digit in ${lang}: ${k} (use Western digits)`);
    }
  }
  for (const [k, v] of A) {
    if (!E.has(k)) continue;
    const a = [...variables(v)].sort().join(",");
    const e = [...variables(E.get(k))].sort().join(",");
    if (a !== e) errors.push(`placeholders differ for ${k}: ar {${a}} vs en {${e}}`);
  }

  const used = new Set();
  const all = new Set([...A.keys(), ...E.keys()]);
  for (const f of files) {
    const { namespaces, direct, literals } = usageOf(f.text);
    const scopes = namespaces.length ? namespaces : [""];
    for (const lit of literals) {
      for (const ns of [...scopes, ""]) {
        const full = ns ? `${ns}.${lit}` : lit;
        if (all.has(full)) used.add(full);
      }
    }
    for (const key of direct) {
      const candidates = scopes.map((ns) => (ns ? `${ns}.${key}` : key));
      const hit = candidates.find((c) => all.has(c));
      if (hit) used.add(hit);
      else errors.push(`missing key used in ${f.path}: ${candidates.join(" or ")}`);
    }
  }
  for (const k of all) {
    if (owned.includes(k.split(".")[0]) && !used.has(k)) errors.push(`unused key in an owned namespace: ${k}`);
  }
  return errors;
}

function walk(dir, acc = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, acc);
    else if (/\.(tsx?|jsx?)$/.test(name)) acc.push(p);
  }
  return acc;
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const load = (l) => JSON.parse(readFileSync(join(root, "messages", `${l}.json`), "utf8"));
  const files = walk(join(root, "src")).map((p) => ({ path: relative(root, p).split(sep).join("/"), text: readFileSync(p, "utf8") }));
  const errors = analyse({ ar: load("ar"), en: load("en"), files });
  if (errors.length) {
    for (const e of errors) console.error(e);
    console.error(`\ncheck-translations: ${errors.length} problem(s).`);
    process.exit(1);
  }
  console.log("check-translations: both languages complete, no missing or unused keys");
}
