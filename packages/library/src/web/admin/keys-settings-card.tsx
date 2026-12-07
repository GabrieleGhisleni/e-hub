import { Loader2Icon } from "lucide-react";
import { useCallback, useEffect, useId, useState, type FormEvent, type ReactNode } from "react";
import type { SettingsResponse } from "@shared/settings";
import { Alert, AlertDescription } from "@ehub/ui/components/alert";
import { Button } from "@ehub/ui/components/button";
import { Input } from "@ehub/ui/components/input";
import { Label } from "@ehub/ui/components/label";
import { adminApi } from "./api";
import { friendlyMessage } from "./lib/errors";

/** A labelled field: the label above, the help text (and the optional action) below, as in the other settings cards. */
function Field({
  id,
  label,
  hint,
  action,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint || action ? (
        <div className="flex items-center justify-between gap-3">
          {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : <span />}
          {action}
        </div>
      ) : null}
    </div>
  );
}

/** A sub-group of the card: a serif heading (smaller than the card title), a help line, then its fields. */
function Group({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  const titleId = useId();
  return (
    <div role="group" aria-labelledby={titleId} className="flex flex-col gap-4 border-t border-border pt-6 first:border-t-0 first:pt-0">
      <div className="flex flex-col gap-1">
        <h3 id={titleId} className="font-serif text-base font-medium">
          {title}
        </h3>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      {children}
    </div>
  );
}

function keyHint(has: boolean, source: "personal" | "env" | null): string {
  if (!has) return "Non impostata.";
  return source === "env" ? "Impostata in .env.local (solo in locale)." : "Impostata. Lasciala vuota per non cambiarla.";
}

/** The user's own keys: LLM router for the chat and the summaries, Groq for the transcriptions. Keys are never shown back. */
export function KeysSettingsCard() {
  const [state, setState] = useState<SettingsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [baseUrl, setBaseUrl] = useState("");
  const [model, setModel] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [groqKey, setGroqKey] = useState("");

  const apply = useCallback((next: SettingsResponse) => {
    setState(next);
    setBaseUrl(next.ai.baseUrl ?? "");
    setModel(next.ai.model ?? "");
  }, []);

  useEffect(() => {
    adminApi.settings().then(apply, (e: unknown) => setError(friendlyMessage(e)));
  }, [apply]);

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      apply(
        await adminApi.saveSettings({
          baseUrl: baseUrl.trim(),
          model: model.trim(),
          ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}),
          ...(groqKey.trim() ? { groqApiKey: groqKey.trim() } : {}),
        }),
      );
      setApiKey("");
      setGroqKey("");
      setSaved(true);
    } catch (e) {
      setError(friendlyMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function clear(field: "apiKey" | "groqApiKey") {
    setBusy(true);
    setError(null);
    try {
      apply(await adminApi.saveSettings({ [field]: null }));
    } catch (e) {
      setError(friendlyMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-lg border border-border p-5" aria-labelledby="settings-keys">
      <h2 id="settings-keys" className="font-serif text-lg font-medium">
        Chiavi personali
      </h2>
      <p className="mt-1 mb-4 text-sm text-muted-foreground">
        Sono solo tue e restano sul server, in un file riservato: non vengono mai mostrate di nuovo. Senza le tue, le
        funzioni qui sotto non sono disponibili.
      </p>
      {!state && !error ? <Loader2Icon className="animate-spin text-muted-foreground" aria-label="Caricamento" /> : null}
      {state ? (
        <form onSubmit={save} className="flex w-full max-w-md flex-col gap-6">
          <Group
            title="Chat AI e riassunti"
            description="Serve alla chat su libri, esplorazioni ed episodi (anche per salvare note) e ai riassunti dei libri. Qualsiasi servizio compatibile OpenAI."
          >
            <Field id="ai-base-url" label="Indirizzo del servizio" hint="Ad esempio https://…/v1. Vuoto = router predefinito.">
              <Input id="ai-base-url" type="url" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} placeholder="https://…/v1" />
            </Field>
            <Field
              id="ai-key"
              label="Chiave API"
              hint={keyHint(state.ai.hasKey, state.ai.source)}
              action={
                state.ai.source === "personal" ? (
                  <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void clear("apiKey")}>
                    Rimuovi
                  </Button>
                ) : null
              }
            >
              <Input
                id="ai-key"
                type="password"
                autoComplete="off"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder={state.ai.hasKey ? "••••••••" : ""}
              />
            </Field>
            <Field id="ai-model" label="Modello" hint="Vuoto = predefinito («smart»).">
              <Input id="ai-model" value={model} onChange={(e) => setModel(e.target.value)} placeholder="smart" />
            </Field>
          </Group>
          <Group
            title="Trascrizioni podcast"
            description="Serve a trascrivere gli episodi dei podcast con Groq. Senza chiave le trascrizioni non partono."
          >
            <Field
              id="groq-key"
              label="Chiave Groq"
              hint={keyHint(state.groq.hasKey, state.groq.source)}
              action={
                state.groq.source === "personal" ? (
                  <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void clear("groqApiKey")}>
                    Rimuovi
                  </Button>
                ) : null
              }
            >
              <Input
                id="groq-key"
                type="password"
                autoComplete="off"
                value={groqKey}
                onChange={(e) => setGroqKey(e.target.value)}
                placeholder={state.groq.hasKey ? "••••••••" : ""}
              />
            </Field>
          </Group>
          {error ? (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}
          <div className="flex items-center gap-3">
            <Button type="submit" disabled={busy}>
              {busy ? <Loader2Icon className="animate-spin" /> : null}
              Salva
            </Button>
            {saved ? <span role="status" className="text-sm text-muted-foreground">Salvato.</span> : null}
          </div>
        </form>
      ) : error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
    </section>
  );
}
