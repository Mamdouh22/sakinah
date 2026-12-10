// Fails the build on physical-direction utilities. One layout serves both directions only if every
// utility is logical (ms-, me-, ps-, pe-, start-, end-, text-start, border-s, rounded-s ...).
// A line may opt out with the comment marker `physical-ok`.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const PHYSICAL = String.raw`(?:-?(?:ml|mr|pl|pr|left|right)|text-left|text-right|float-left|float-right|clear-left|clear-right|border-l|border-r|rounded-l|rounded-r|rounded-tl|rounded-tr|rounded-bl|rounded-br|scroll-ml|scroll-mr|scroll-pl|scroll-pr|inset-l|inset-r)`;
const RE = new RegExp(String.raw`(?<![\w-])(?:[a-z0-9-]+:)*${PHYSICAL}(?:-[\w\[\]./%()-]+)?(?![\w-])`, "g");

// Tailwind's own rtl: and ltr: variants follow the page language, not the nearest direction, so an arrow
// inside a nested dir="ltr" frame would still flip. Use dir-rtl: and dir-ltr: (globals.css), built on :dir().
const BARE_DIRECTION_VARIANT = /(?<![\w-])(?:[a-z0-9-]+:)*(?:rtl|ltr):[^\s"'`]+/g;

export function findViolations(text) {
  const out = [];
  text.split("\n").forEach((line, i) => {
    if (line.includes("physical-ok")) return;
    // Only inspect string literals so identifiers and prose are not flagged.
    for (const lit of line.matchAll(/(["'`])((?:\\.|(?!\1).)*)\1/g)) {
      RE.lastIndex = 0;
      let m;
      while ((m = RE.exec(lit[2]))) out.push({ line: i + 1, match: m[0] });
      for (const v of lit[2].matchAll(BARE_DIRECTION_VARIANT)) out.push({ line: i + 1, match: v[0], hint: "use dir-rtl: or dir-ltr:" });
    }
  });
  return out;
}

function walk(dir, acc = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, acc);
    else if (/\.(tsx?|jsx?|css)$/.test(name)) acc.push(p);
  }
  return acc;
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const root = fileURLToPath(new URL("..", import.meta.url));
  let failed = 0;
  for (const file of walk(join(root, "src"))) {
    if (file.endsWith(".css")) continue;
    for (const v of findViolations(readFileSync(file, "utf8"))) {
      console.error(`${relative(root, file).split(sep).join("/")}:${v.line}  physical utility: ${v.match}${v.hint ? ` (${v.hint})` : ""}`);
      failed++;
    }
  }
  if (failed) {
    console.error(`\ncheck-logical-props: ${failed} violation(s). Use logical utilities (ms-, me-, ps-, pe-, start-, end-, text-start ...).`);
    process.exit(1);
  }
  console.log("check-logical-props: no physical-direction utilities in src/");
}
