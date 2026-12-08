import { MonitorIcon, MoonIcon, SunIcon } from "lucide-react";
import { cn } from "./utils";
import { type ThemePreference, useTheme } from "./theme";

const OPTIONS: { value: ThemePreference; label: string; Icon: typeof SunIcon }[] = [
  { value: "system", label: "Sistema", Icon: MonitorIcon },
  { value: "light", label: "Chiaro", Icon: SunIcon },
  { value: "dark", label: "Scuro", Icon: MoonIcon },
];

/**
 * Three-state segmented control (system / light / dark): no popup, each option is a tab stop.
 * `labels` shows the text next to each icon (settings page); by default it is icons only (compact, `title` as tooltip).
 */
export function ThemeToggle({ labels = false }: { labels?: boolean }) {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const activeLabel =
    theme === "system"
      ? `sistema, ${resolvedTheme === "dark" ? "scuro" : "chiaro"}`
      : (OPTIONS.find((option) => option.value === theme)?.label.toLowerCase() ?? "");

  return (
    <div
      role="group"
      aria-label={`Tema (attivo: ${activeLabel})`}
      className={cn(
        "inline-flex shrink-0 items-center gap-0.5 rounded-full border border-border/70 bg-card/80 p-0.5 shadow-xs",
        labels && "min-[375px]:gap-1",
      )}
    >
      {OPTIONS.map(({ value, label, Icon }) => {
        const selected = theme === value;
        return (
          <button
            key={value}
            type="button"
            aria-pressed={selected}
            aria-label={label}
            title={labels ? undefined : label}
            onClick={() => setTheme(value)}
            className={cn(
              "flex shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors",
              "hover:bg-muted hover:text-foreground",
              labels
                ? "h-9 gap-1 px-2 text-sm font-medium min-[375px]:gap-1.5 min-[375px]:px-3"
                : "size-7 sm:size-8",
              selected && "bg-brand-soft text-brand hover:bg-brand-soft hover:text-brand",
            )}
          >
            <Icon aria-hidden className="size-3.5 sm:size-4" />
            {labels ? label : null}
          </button>
        );
      })}
    </div>
  );
}
