/**
 * Who may use the Kobo. The Kobo is one physical device on the owner's LAN, so in the hosted setup only the owner's
 * requests reach it (`KOBO_OWNER_EMAIL`): for everybody else every Kobo operation is a quiet no-op (no sync, no queue)
 * and the UI hides the section. Without a policy (CLI, local server, tests) the Kobo is always allowed.
 *
 * A user whose e-reader is a Kindle (personal settings, `ereader: "kindle"`) never reaches the Kobo either: the server
 * runs their requests inside `withoutKobo`, whatever the policy says.
 */
import { AsyncLocalStorage } from "node:async_hooks";

let policy: (() => boolean) | null = null;
const disabled = new AsyncLocalStorage<true>();

/** The hosted API installs its rule here at boot (`() => current user is the owner`). `null` removes it. */
export function setKoboAccessPolicy(next: (() => boolean) | null): void {
  policy = next;
}

/** Runs `fn` (and everything it awaits) with the Kobo switched off: `koboAllowed()` is false inside. */
export function withoutKobo<T>(fn: () => T): T {
  return disabled.run(true, fn);
}

/** True when the current caller may touch the Kobo. */
export function koboAllowed(): boolean {
  if (disabled.getStore()) return false;
  return policy ? policy() : true;
}
