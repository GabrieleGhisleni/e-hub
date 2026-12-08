/**
 * Public-side mount points for the admin UI (src/web/admin, owned by W4a).
 *
 * `__ELIB_ADMIN__` is a Vite `define`: `true` in dev, `false` in the Pages build. Every `import()` of the admin
 * module sits inside `if (__ELIB_ADMIN__)`, so the production build drops it (no admin chunk at all; W3b checks
 * that the admin marker string is absent from dist/). In public mode the slots render nothing.
 */
import { type ComponentType, lazy, type ReactNode, Suspense, useEffect, useState } from "react";
import type { Ereader } from "@shared/settings";
import type { ZlibrarySearchSheetProps } from "./admin/zlibrary-search-sheet";
import type { AdminModule, BookAdminActionsProps, LibraryAdminBarProps } from "./admin/types";

let AdminApp: ComponentType | null = null;
let AdminChrome: ComponentType | null = null;
let LibraryAdminBar: ComponentType<LibraryAdminBarProps> | null = null;
let BookAdminActions: ComponentType<BookAdminActionsProps> | null = null;
let NewTopicButton: ComponentType | null = null;
let ZlibrarySettingsCard: ComponentType | null = null;
let ZlibrarySearchSheet: ComponentType<ZlibrarySearchSheetProps> | null = null;
let KeysSettingsCard: ComponentType | null = null;
let EreaderSettingsCard: ComponentType | null = null;
let ServicesHealthCard: ComponentType | null = null;

if (__ELIB_ADMIN__) {
  ZlibrarySearchSheet = lazy(() =>
    import("./admin/zlibrary-search-sheet").then((m) => ({ default: m.ZlibrarySearchSheet })),
  );
  const load = (): Promise<AdminModule> => import("./admin/index.tsx");
  AdminApp = lazy(() => load().then((m) => ({ default: m.AdminApp })));
  AdminChrome = lazy(() => load().then((m) => ({ default: m.AdminChrome })));
  LibraryAdminBar = lazy(() => load().then((m) => ({ default: m.LibraryAdminBar })));
  BookAdminActions = lazy(() => load().then((m) => ({ default: m.BookAdminActions })));
  ZlibrarySettingsCard = lazy(() => load().then((m) => ({ default: m.ZlibrarySettingsCard as ComponentType })));
  ServicesHealthCard = lazy(() => load().then((m) => ({ default: m.ServicesHealthCard as ComponentType })));
  KeysSettingsCard = lazy(() => load().then((m) => ({ default: m.KeysSettingsCard as ComponentType })));
  EreaderSettingsCard = lazy(() => load().then((m) => ({ default: m.EreaderSettingsCard as ComponentType })));
  NewTopicButton = lazy(() => load().then((m) => ({ default: m.NewTopicButton as ComponentType })));
}

/** Element for the `admin/*` route (only registered when `__ELIB_ADMIN__`). */
export function AdminAppSlot() {
  if (!AdminApp) return null;
  return (
    <Suspense
      fallback={<p className="px-6 py-16 text-center text-muted-foreground">Caricamento…</p>}
    >
      <AdminApp />
    </Suspense>
  );
}

/** Toaster + report dialog of the admin UI; rendered once by the root layout. */
export function AdminChromeSlot() {
  if (!AdminChrome) return null;
  return (
    <Suspense fallback={null}>
      <AdminChrome />
    </Suspense>
  );
}

export function LibraryAdminBarSlot(props: LibraryAdminBarProps) {
  if (!LibraryAdminBar) return null;
  return (
    <Suspense fallback={null}>
      <LibraryAdminBar {...props} />
    </Suspense>
  );
}

/** `fallback`: what stays on screen while the admin chunk loads (e.g. the static status badge). */
export function BookAdminActionsSlot({
  fallback = null,
  ...props
}: BookAdminActionsProps & { fallback?: ReactNode }) {
  if (!BookAdminActions) return fallback;
  return (
    <Suspense fallback={fallback}>
      <BookAdminActions {...props} />
    </Suspense>
  );
}

/** "+" next to the topic filters: adds a topic. */
export function NewTopicSlot() {
  if (!NewTopicButton) return null;
  return (
    <Suspense fallback={null}>
      <NewTopicButton />
    </Suspense>
  );
}

/** Z-Library account card for the app settings page (nothing in the public build). */
export function ZlibrarySettingsSlot() {
  if (!ZlibrarySettingsCard) return null;
  return (
    <Suspense fallback={null}>
      <ZlibrarySettingsCard />
    </Suspense>
  );
}

/** Health of the connected services, for the app settings page (nothing in the public build). */
export function ServicesHealthSlot() {
  if (!ServicesHealthCard) return null;
  return (
    <Suspense fallback={null}>
      <ServicesHealthCard />
    </Suspense>
  );
}

/** Personal keys card for the app settings page (nothing in the public build). */
export function KeysSettingsSlot() {
  if (!KeysSettingsCard) return null;
  return (
    <Suspense fallback={null}>
      <KeysSettingsCard />
    </Suspense>
  );
}

/** E-reader card (Kobo or Kindle) for the app settings page (nothing in the public build). */
export function EreaderSettingsSlot() {
  if (!EreaderSettingsCard) return null;
  return (
    <Suspense fallback={null}>
      <EreaderSettingsCard />
    </Suspense>
  );
}

export function ZlibrarySearchSlot(props: ZlibrarySearchSheetProps) {
  if (!ZlibrarySearchSheet) return null;
  return (
    <Suspense fallback={null}>
      <ZlibrarySearchSheet {...props} />
    </Suspense>
  );
}

/**
 * The logged-in user's e-reader, for public pages that depend on it (the reading statistics exist only for the Kobo).
 * `null` while it loads. Without the admin (the demo) it is the Kobo: the demo data has KOReader statistics.
 */
export function useEreaderSlot(): Ereader | null {
  const [value, setValue] = useState<Ereader | null>(__ELIB_ADMIN__ ? null : "kobo");
  useEffect(() => {
    if (!__ELIB_ADMIN__) return;
    let unsubscribe: (() => void) | undefined;
    let live = true;
    void import("./admin/ereader").then(
      (m) => {
        if (live) unsubscribe = m.subscribeEreader(setValue);
      },
      () => {
        if (live) setValue("kobo");
      },
    );
    return () => {
      live = false;
      unsubscribe?.();
    };
  }, []);
  return value;
}
