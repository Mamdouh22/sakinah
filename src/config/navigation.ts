/**
 * Navigation entries. data-model.md `Navigation entry.placement`.
 * Client: 5 entries, all on the bottom bar. Professional: 8 entries; calendar, bookings and clients
 * on the bar (with a More button), the other 5 in the More sheet.
 */
// i18n-namespace: nav
export type NavArea = "client" | "professional";
export type NavPlacement = "bar" | "more";

export type NavEntry = {
  id: string;
  icon: string;
  /** Sidebar label key in the `nav` namespace. */
  labelKey: string;
  /** Bottom bar label key, when it differs from the sidebar label. */
  barLabelKey?: string;
  href: string;
  area: NavArea;
  placement: NavPlacement;
};

export const CLIENT_NAV: NavEntry[] = [
  { id: "profile", icon: "home", labelKey: "client.profile", href: "/client/profile", area: "client", placement: "bar" },
  { id: "new-booking", icon: "add_circle", labelKey: "client.newBooking", href: "/client/new-booking", area: "client", placement: "bar" },
  { id: "favorites", icon: "favorite", labelKey: "client.favorites", href: "/client/favorites", area: "client", placement: "bar" },
  { id: "next-session", icon: "event_available", labelKey: "client.nextSession", href: "/client/next-session", area: "client", placement: "bar" },
  { id: "history", icon: "history", labelKey: "client.history", href: "/client/history", area: "client", placement: "bar" },
];

export const PROFESSIONAL_NAV: NavEntry[] = [
  { id: "calendar", icon: "calendar_month", labelKey: "pro.calendar", href: "/pro/calendar", area: "professional", placement: "bar" },
  {
    id: "bookings",
    icon: "receipt_long",
    labelKey: "pro.bookingsSidebar",
    barLabelKey: "pro.bookingsBar",
    href: "/pro/bookings",
    area: "professional",
    placement: "bar",
  },
  { id: "clients", icon: "group", labelKey: "pro.clients", href: "/pro/clients", area: "professional", placement: "bar" },
  { id: "profile", icon: "badge", labelKey: "pro.profile", href: "/pro/profile", area: "professional", placement: "more" },
  { id: "hours", icon: "schedule", labelKey: "pro.hours", href: "/pro/hours", area: "professional", placement: "more" },
  { id: "referrals", icon: "link", labelKey: "pro.referrals", href: "/pro/referrals", area: "professional", placement: "more" },
  { id: "billing", icon: "payments", labelKey: "pro.billing", href: "/pro/billing", area: "professional", placement: "more" },
  { id: "settings", icon: "settings", labelKey: "pro.settings", href: "/pro/settings", area: "professional", placement: "more" },
];

/** An entry is active when the route is its page or one beneath it. `pathname` has no locale prefix. */
export function isActive(entry: NavEntry, pathname: string): boolean {
  return pathname === entry.href || pathname.startsWith(`${entry.href}/`);
}

/** The More button is active when the current page is any of the entries inside the More sheet. */
export function isMoreActive(entries: NavEntry[], pathname: string): boolean {
  return entries.some((e) => e.placement === "more" && isActive(e, pathname));
}
