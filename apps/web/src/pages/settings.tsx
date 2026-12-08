import { KeyRound, LogOut } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { EreaderSettingsSlot, KeysSettingsSlot, ServicesHealthSlot, ZlibrarySettingsSlot } from "@ehub/library/web";
import { Container, PageHeader, ThemeToggle } from "@ehub/ui";
import { Button } from "@ehub/ui/components/button";
import { GOOGLE_CLIENT_ID, currentSession, logout } from "../session";
import { GoogleSignIn } from "../components/account-button";

function Section({ id, title, hint, children }: { id: string; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border bg-card p-4 sm:p-5" aria-labelledby={id}>
      <h2 id={id} className="font-serif text-lg font-medium">
        {title}
      </h2>
      {hint ? <p className="mt-1 text-sm text-muted-foreground">{hint}</p> : null}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function AccountSection() {
  const [copied, setCopied] = useState<"idle" | "ok" | "error">("idle");
  if (!currentSession) {
    return GOOGLE_CLIENT_ID ? (
      <GoogleSignIn />
    ) : (
      <div className="space-y-2 text-sm">
        <p className="text-muted-foreground">L’accesso con Google non è configurato.</p>
        <Link to="/" className="inline-block font-medium text-brand underline underline-offset-4">
          Torna alla demo
        </Link>
      </div>
    );
  }
  const session = currentSession;

  async function copyToken() {
    try {
      await navigator.clipboard.writeText(session.token);
      setCopied("ok");
    } catch {
      setCopied("error");
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm wrap-anywhere">
        Collegato come <strong>{session.email}</strong>
      </p>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={copyToken}>
          <KeyRound aria-hidden />
          Copia il token per la CLI
        </Button>
        <Button variant="outline" size="sm" onClick={logout}>
          <LogOut aria-hidden />
          Esci
        </Button>
      </div>
      <p role="status" className="text-sm text-muted-foreground empty:sr-only">
        {copied === "ok" ? "Token copiato." : copied === "error" ? "Copia non riuscita. Riprova." : null}
      </p>
    </div>
  );
}

/** App-wide settings: appearance, account, linked services. */
export function SettingsPage() {
  useEffect(() => {
    document.title = "Impostazioni · e-hub";
    return () => {
      document.title = "e-hub";
    };
  }, []);

  const account = (
    <Section
      id="settings-account"
      title={currentSession ? "Account" : "Accedi a e-hub"}
      hint={!currentSession && GOOGLE_CLIENT_ID ? "Accedi per ritrovare libri, podcast e note personali." : undefined}
    >
      <AccountSection />
    </Section>
  );

  return (
    <Container className="pb-16">
      <div className="mx-auto w-full max-w-3xl">
        <PageHeader title="Impostazioni" className="pt-8 pb-0" />
        <div className="mt-6 flex flex-col gap-4 sm:mt-8 sm:gap-6">
          {currentSession ? null : account}
          <Section id="settings-theme" title="Aspetto">
            <ThemeToggle labels />
          </Section>
          {currentSession ? account : null}
          <EreaderSettingsSlot />
          <ServicesHealthSlot />
          <KeysSettingsSlot />
          <ZlibrarySettingsSlot />
        </div>
      </div>
    </Container>
  );
}
