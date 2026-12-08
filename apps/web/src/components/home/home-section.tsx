import { ArrowRight, type LucideIcon } from "lucide-react";
import { type ReactNode, useId } from "react";
import { Link } from "react-router";
import { Button } from "@ehub/ui/components/button";

type SectionAction = { href: string; label: string };

function SectionLink({ href, label }: SectionAction) {
  return (
    <Link
      to={href}
      className="inline-flex min-h-11 w-fit items-center gap-1.5 rounded-md px-1 text-sm font-medium text-brand underline-offset-4 hover:underline"
    >
      {label}
      <ArrowRight className="size-3.5 shrink-0" aria-hidden />
    </Link>
  );
}

export function HomeSection({
  title,
  icon: Icon,
  action,
  module,
  busy = false,
  children,
}: {
  title: string;
  icon: LucideIcon;
  action?: SectionAction;
  /** Selects the accent colour of the block (see theme.css). */
  module: "library" | "podcasts" | "notes";
  busy?: boolean;
  children: ReactNode;
}) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} aria-busy={busy} data-module={module} className="min-w-0">
      <div className="mb-2 flex min-h-11 flex-wrap items-center justify-between gap-x-3">
        <h2 id={headingId} className="flex min-w-0 items-center gap-2.5 text-xl leading-snug font-semibold tracking-tight sm:text-2xl">
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand-soft text-brand" aria-hidden>
            <Icon className="size-4" strokeWidth={1.75} />
          </span>
          {title}
        </h2>
        {action ? <SectionLink {...action} /> : null}
      </div>
      {busy ? <span className="sr-only">Caricamento…</span> : null}
      {children}
    </section>
  );
}

export function SectionEmpty({ children, action }: { children: ReactNode; action: SectionAction }) {
  return (
    <div className="rounded-xl border border-dashed bg-card/60 px-4 pt-4 pb-1">
      <p className="text-sm text-muted-foreground">{children}</p>
      <div className="-ml-1 mt-1">
        <SectionLink {...action} />
      </div>
    </div>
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

export const ROW_GROUP = "divide-y rounded-xl border bg-card [&>li:first-child>a]:rounded-t-xl [&>li:last-child>a]:rounded-b-xl";
export const ROW_LINK = "group block px-4 py-3 transition-colors hover:bg-brand-soft/55 focus-visible:relative focus-visible:z-10 focus-visible:outline-offset-[-2px]";
