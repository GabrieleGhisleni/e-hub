/** The frame every block of the home page shares: heading + "Vedi tutto", and its empty / failed states. */
import { type ReactNode, useId } from "react";
import { Link } from "react-router";
import { Button } from "@ehub/ui/components/button";

export function HomeSection({
  title,
  allHref,
  module,
  busy = false,
  children,
}: {
  title: string;
  allHref: string;
  /** Selects the accent colour of the block (see theme.css). */
  module: "library" | "podcasts" | "notes";
  busy?: boolean;
  children: ReactNode;
}) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} aria-busy={busy} data-module={module} className="min-w-0">
      <div className="mb-3 flex items-baseline justify-between gap-4">
        <h2 id={headingId} className="text-xl font-semibold tracking-tight sm:text-2xl">
          {title}
        </h2>
        <Link
          to={allHref}
          className="-my-2 shrink-0 rounded-md py-2 text-sm font-medium text-brand underline-offset-4 hover:underline"
        >
          Vedi tutto<span className="sr-only">: {title}</span>
        </Link>
      </div>
      {busy ? <span className="sr-only">Caricamento…</span> : null}
      {children}
    </section>
  );
}

export function SectionEmpty({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-xl border border-dashed px-4 py-6 text-sm text-muted-foreground">{children}</p>
  );
}

export function SectionError({ children, onRetry }: { children: ReactNode; onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-dashed px-4 py-4">
      <p className="min-w-0 flex-1 text-sm text-muted-foreground">{children}</p>
      <Button size="sm" variant="outline" onClick={onRetry}>
        Riprova
      </Button>
    </div>
  );
}

/** Shared look of the clickable cards. */
export const CARD = "rounded-xl border bg-card transition-colors hover:border-brand/50";
