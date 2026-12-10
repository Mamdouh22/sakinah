// Fails the build on hard-coded colours and on arbitrary size, spacing, radius or type values
// that are not backed by a token. src/theme/theme.css and src/theme/tokens.ts (the email copy of the values, kept equal by a test) are the only files allowed to hold values.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const NAMED = "red|blue|green|yellow|orange|purple|pink|brown|black|white|gray|grey|cyan|magenta|teal|navy|maroon|olive|lime|aqua|silver|gold|ivory|beige|coral|salmon|crimson|indigo|violet|tan|khaki";
const PALETTE = "slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose";
const PREFIX = "bg|text|border|ring|fill|stroke|from|to|via|outline|divide|shadow|accent|caret|decoration|placeholder";

const RULES = [
  { name: "hex colour", re: /#[0-9a-fA-F]{8}\b|#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{4}\b|#[0-9a-fA-F]{3}\b(?![\w-])/g },
  { name: "colour function", re: /\b(?:rgba?|hsla?|hwb|oklch|oklab|lab|lch|color|color-mix)\(/g },
  { name: "named colour in a style", re: new RegExp(`\\b(?:color|background(?:-color)?|border(?:-color)?|fill|stroke|outline-color)\\s*:\\s*['"]?(?:${NAMED})\\b`, "gi") },
  { name: "palette colour class", re: new RegExp(`(?<![\\w-])(?:${PREFIX})-(?:${PALETTE})(?:-\\d{2,3})?(?![\\w-])`, "g") },
  { name: "raw white/black class", re: new RegExp(`(?<![\\w-])(?:${PREFIX})-(?:black)(?![\\w-])`, "g") },
  { name: "arbitrary colour class", re: /(?<![\w-])[a-z-]+-\[(?:#|rgb|hsl|oklch|color\()[^\]]*\]/g },
  {
    name: "arbitrary size, spacing, radius or type value",
    re: /(?<![\w-])(?:[a-z-]+:)*(?:text|p[xytrblse]?|m[xytrblse]?|gap(?:-[xy])?|space-[xy]|w|h|min-w|min-h|max-w|max-h|size|rounded(?:-[a-z]{1,2})?|top|bottom|left|right|start|end|inset(?:-[xy])?|leading|tracking|basis|border(?:-[a-z])?|ring|outline)-\[[^\]]*?(?:\d+(?:\.\d+)?(?:px|rem|em)\b)[^\]]*\]/g,
  },
];

export function findViolations(text) {
  const out = [];
  const lines = text.split("\n");
  lines.forEach((line, i) => {
    if (/\btoken-ok\b/.test(line)) return;
    for (const rule of RULES) {
      rule.re.lastIndex = 0;
      let m;
      while ((m = rule.re.exec(line))) out.push({ line: i + 1, rule: rule.name, match: m[0] });
    }
  });
  return out;
}

function walk(dir, acc = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, acc);
    else if (/\.(tsx?|css|mjs|js|jsx)$/.test(name)) acc.push(p);
  }
  return acc;
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const src = join(root, "src");
  const themeFiles = new Set([join("src", "theme", "theme.css"), join("src", "theme", "tokens.ts")]);
  let failed = 0;
  for (const file of walk(src)) {
    const rel = relative(root, file);
    if (themeFiles.has(rel)) continue;
    for (const v of findViolations(readFileSync(file, "utf8"))) {
      console.error(`${rel.split(sep).join("/")}:${v.line}  ${v.rule}: ${v.match}`);
      failed++;
    }
  }
  if (failed) {
    console.error(`\ncheck-tokens: ${failed} violation(s). Use a design token (see src/theme/theme.css).`);
    process.exit(1);
  }
  console.log("check-tokens: no hard-coded colours or untokenised size values in src/");
}
