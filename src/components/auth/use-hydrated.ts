import { useSyncExternalStore } from "react";

const noSubscription = () => () => {};

/**
 * False in the server-rendered page and until the browser has attached the page's script, then true. Forms keep their
 * submit button disabled until then, so a submit can never be a plain browser form post (which would put what was typed,
 * a password, into the address when the method is GET).
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(noSubscription, () => true, () => false);
}
