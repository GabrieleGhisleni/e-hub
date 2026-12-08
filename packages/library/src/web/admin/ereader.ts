/**
 * The e-reader of the logged-in user (Impostazioni → Lettore di ebook), read once per page load and shared by every
 * admin component: with a Kindle the Kobo controls disappear and «Invia al Kindle» shows up.
 */
import { useEffect, useState } from "react";
import type { Ereader } from "@shared/settings";
import { adminApi } from "./api";

let cached: Promise<Ereader> | null = null;
const listeners = new Set<(value: Ereader) => void>();

function load(): Promise<Ereader> {
  cached ??= adminApi.settings().then(
    (settings) => settings.reader.ereader,
    () => {
      cached = null; // try again on the next mount
      return "kobo" as const;
    },
  );
  return cached;
}

/** After a save: every mounted component follows the new choice. */
export function publishEreader(value: Ereader): void {
  cached = Promise.resolve(value);
  for (const listener of listeners) listener(value);
}

/** Calls `listener` with the e-reader once it is known, then after every save; returns the unsubscribe. */
export function subscribeEreader(listener: (value: Ereader) => void): () => void {
  let live = true;
  void load().then((v) => {
    if (live) listener(v);
  });
  listeners.add(listener);
  return () => {
    live = false;
    listeners.delete(listener);
  };
}

/** `null` while loading: show neither the Kobo nor the Kindle controls until it is known. */
export function useEreader(): Ereader | null {
  const [value, setValue] = useState<Ereader | null>(null);
  useEffect(() => subscribeEreader(setValue), []);
  return value;
}
