import { useEffect } from "react";

export const SITE_NAME = "e-hub";

/** Sets `document.title` to "<title> · e-hub" (or just the site name). */
export function useDocumentTitle(title: string | null | undefined): void {
  useEffect(() => {
    document.title = title ? `${title} · ${SITE_NAME}` : SITE_NAME;
  }, [title]);
}
