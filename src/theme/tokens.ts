/** Token names, for tests only. Values live in theme.css. */
export const TOKEN_NAMES = [
  "white", "primary", "deep", "sage", "mint", "canvas", "sand", "border", "field", "ink", "ink-2", "ink-3", "on-sage",
  "clay", "clay-deep", "clay-ink",
  "review-bg", "review-fg", "ok-bg", "ok-fg", "bad-bg", "bad-fg", "idle-bg", "idle-fg", "overlay",
  "font", "fs-caption", "fs-ui", "fs-body", "fs-card", "fs-section", "fs-page", "fs-display",
  "s1", "s2", "s3", "s4", "s5", "s6",
  "r-small", "r-input", "r-card", "r-dialog", "r-pill",
  "h-dense", "h-touch", "h-primary",
  "sh-float", "sh-dialog",
  "auth-card-max", "email-max", "hit-show-password", "alert-actions-gap", "alert-actions-top",
  "apply-card-max", "review-side-width",
] as const;

/**
 * Values the emails need in code (G39). Email programs do not support CSS variables, so the email
 * templates read these. They are a copy of the same-named values in theme.css, and
 * tests/unit/tokens.test.ts fails if the two ever differ. This file is a theme file: it is the only
 * place besides theme.css allowed to hold a colour value.
 */
export const EMAIL_TOKENS = {
  colour: {
    canvas: "#faf8f5",
    white: "#ffffff",
    primary: "#3f5e4d",
    deep: "#284636",
    border: "#e5e0d8",
    ink: "#1c2520",
    ink2: "#4a5550",
    ink3: "#5f6b65",
  },
  font: '"Noto Sans Arabic", "Noto Sans", system-ui, sans-serif',
  fontSize: { caption: "13px", ui: "15px", body: "16px", card: "18px", section: "22px" },
  space: { s2: "8px", s3: "12px", s4: "16px", s5: "24px" },
  radius: { input: "16px", card: "24px" },
  size: { emailMax: "560px", touch: "44px", primary: "52px" },
} as const;

/** Where each EMAIL_TOKENS value comes from in theme.css (used by the test that keeps them equal). */
export const EMAIL_TOKEN_SOURCES: ReadonlyArray<readonly [string, string]> = [
  ["canvas", EMAIL_TOKENS.colour.canvas],
  ["white", EMAIL_TOKENS.colour.white],
  ["primary", EMAIL_TOKENS.colour.primary],
  ["deep", EMAIL_TOKENS.colour.deep],
  ["border", EMAIL_TOKENS.colour.border],
  ["ink", EMAIL_TOKENS.colour.ink],
  ["ink-2", EMAIL_TOKENS.colour.ink2],
  ["ink-3", EMAIL_TOKENS.colour.ink3],
  ["font", EMAIL_TOKENS.font],
  ["fs-caption", EMAIL_TOKENS.fontSize.caption],
  ["fs-ui", EMAIL_TOKENS.fontSize.ui],
  ["fs-body", EMAIL_TOKENS.fontSize.body],
  ["fs-card", EMAIL_TOKENS.fontSize.card],
  ["fs-section", EMAIL_TOKENS.fontSize.section],
  ["s2", EMAIL_TOKENS.space.s2],
  ["s3", EMAIL_TOKENS.space.s3],
  ["s4", EMAIL_TOKENS.space.s4],
  ["s5", EMAIL_TOKENS.space.s5],
  ["r-input", EMAIL_TOKENS.radius.input],
  ["r-card", EMAIL_TOKENS.radius.card],
  ["email-max", EMAIL_TOKENS.size.emailMax],
  ["h-touch", EMAIL_TOKENS.size.touch],
  ["h-primary", EMAIL_TOKENS.size.primary],
];
