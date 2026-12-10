/**
 * Icon from the self-hosted Material Symbols Outlined font.
 * Names describe the glyph in a left-to-right layout. Directional glyphs flip in
 * right-to-left layouts (design-system gap G17). Everything else never flips.
 */
const MIRRORED = new Set([
  "chevron_left",
  "chevron_right",
  "arrow_back",
  "arrow_forward",
  "arrow_back_ios",
  "arrow_forward_ios",
  "navigate_before",
  "navigate_next",
  "keyboard_arrow_left",
  "keyboard_arrow_right",
  "send",
]);

export function isMirroredIcon(name: string): boolean {
  return MIRRORED.has(name);
}

export function Icon({ name, className = "" }: { name: string; className?: string }) {
  const flip = isMirroredIcon(name) ? "dir-rtl:-scale-x-100" : "";
  return (
    <span
      aria-hidden="true"
      data-icon={name}
      className={`material-symbols-outlined ${flip} ${className}`}
    >
      {name}
    </span>
  );
}
