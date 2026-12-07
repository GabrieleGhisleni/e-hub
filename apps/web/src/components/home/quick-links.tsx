import { BookOpen, Compass, Headphones, StickyNote } from "lucide-react";
import { Link } from "react-router";

const DESTINATIONS = [
  { to: "/library", module: "library", title: "Libreria", icon: BookOpen },
  { to: "/podcasts", module: "podcasts", title: "Podcast", icon: Headphones },
  // Explorations have no accent of their own: they reuse the library's, as in the shell.
  { to: "/explore", module: "library", title: "Esplorazioni", icon: Compass },
  { to: "/notes", module: "notes", title: "Note", icon: StickyNote },
] as const;

export function QuickLinks() {
  return (
    <nav aria-label="Sezioni di e-hub">
      <ul className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
        {DESTINATIONS.map(({ to, module, title, icon: Icon }) => (
          <li key={to} data-module={module} className="min-w-0">
            <Link
              to={to}
              className="flex min-h-14 items-center gap-2.5 rounded-xl border bg-linear-to-br from-brand-soft via-card to-card px-3 transition-colors hover:border-brand/50 sm:gap-3 sm:px-4"
            >
              <Icon className="size-5 shrink-0 text-brand" strokeWidth={1.75} aria-hidden />
              <span className="truncate font-serif text-lg font-semibold tracking-tight sm:text-xl">{title}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
