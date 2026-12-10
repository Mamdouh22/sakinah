/**
 * The single list of gallery sections and their states. The page renders from it and the
 * Playwright test reads it, so the two cannot drift apart (contracts/ui-components.md).
 * Each state is rendered inside an element with data-gallery-state="section:state".
 */
export const GALLERY_SECTIONS = {
  button: ["default", "hover", "focus", "disabled", "loading", "longLabel"],
  field: ["default", "focus", "filled", "error", "disabled"],
  dropdown: ["closed", "open", "selected", "error", "disabled", "longList", "empty", "longOption"],
  checkbox: ["unchecked", "checked", "focus", "disabled", "error"],
  radio: ["unchecked", "checked", "focus", "disabled", "error"],
  toggle: ["off", "on", "focus", "disabled"],
  textarea: ["default", "nearLimit", "atLimit", "error"],
  fileUpload: ["empty", "selected", "error", "disabled"],
  dialog: ["open", "withDestructive", "scrolling"],
  stepper: ["horizontal", "vertical"],
  segmented: ["twoOptions", "threeOptions", "disabled"],
  statusPill: ["allStatuses", "allTones", "longLabel"],
  card: ["white", "info", "hero"],
  alert: ["success", "info", "warning", "blocking", "withAction", "cannotDismiss"],
  validation: ["email", "mobile", "loginIdentifier", "password"],
  passwordField: ["default", "shown", "error"],
  identifierField: ["default", "filled", "error"],
  formAlert: ["paused", "unconfirmed", "alreadyRegistered", "linkInvalid", "sessionEnded", "passwordSaved", "emailConfirmed", "checkEmail"],
  checkRow: ["unchecked", "checked", "terms", "error"],
  moneyTime: ["money", "priceField", "time"],
  table: ["responsive"],
  weekStrip: ["firstWeek"],
  mirror: ["forcedLtr", "forcedRtl"],
} as const;

export type GallerySection = keyof typeof GALLERY_SECTIONS;

export const SECTION_IDS = Object.keys(GALLERY_SECTIONS) as GallerySection[];

/** Every "section:state" pair the page must show. */
export const ALL_STATES: string[] = SECTION_IDS.flatMap((s) => GALLERY_SECTIONS[s].map((state) => `${s}:${state}`));
