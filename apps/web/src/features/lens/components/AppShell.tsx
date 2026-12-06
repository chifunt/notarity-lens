import type { ReactNode } from "react";
import { Cpu, Info, Sparkles } from "lucide-react";
import { useLensStore } from "../store";
import { TopStepper } from "./TopStepper";

function EngineBadge() {
  const engine = useLensStore((state) => state.engine);
  const llm = engine.reader.kind === "llm";
  const Icon = llm ? Sparkles : Cpu;
  const reader = llm
    ? `Read by ${engine.reader.model ?? "a language model"}, quotes verified`
    : engine.runtime === "browser"
      ? "Read on this device, nothing uploaded"
      : "Read by the rule-based reader";
  const notarity = engine.notarity === "live" ? "Notarity staging" : "Demo booking";

  return (
    <div
      className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground"
      title={engine.reader.warning}
    >
      <Icon className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
      <span className="hidden truncate md:inline">{reader}</span>
      <span className="rounded-full bg-lens-surface-muted px-2 py-0.5 font-medium text-foreground/80">
        {notarity}
      </span>
    </div>
  );
}

export function AppShell({
  children,
  rightRail,
}: {
  children: ReactNode;
  rightRail?: ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <div className="bg-foreground text-primary-foreground">
        <p className="mx-auto flex w-full max-w-[1480px] items-center gap-2 px-4 py-1.5 text-xs sm:px-6">
          <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            Prototype from START Hack Vienna 2026, built for Notarity's challenge. Not an official
            Notarity product: nothing you do here creates a real booking.
          </span>
        </p>
      </div>
      <header className="lens-shell-chrome border-b border-border bg-card">
        <div className="mx-auto flex w-full max-w-[1480px] items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <img
              src={`${import.meta.env.BASE_URL}notarity-logo-name.svg`}
              alt="Notarity"
              className="h-8 w-auto shrink-0"
            />
            <span className="hidden rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary sm:inline-flex">
              Lens
            </span>
          </div>
          <EngineBadge />
        </div>
      </header>
      <TopStepper />
      <main className="mx-auto w-full max-w-[1480px] flex-1 px-4 py-6 sm:px-6 sm:py-8">
        {rightRail ? (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-8">
            <div className="lens-screen-enter min-w-0">{children}</div>
            <aside className="lens-right-rail lg:sticky lg:top-6 lg:self-start">{rightRail}</aside>
          </div>
        ) : (
          <div className="lens-screen-enter">{children}</div>
        )}
      </main>
      <footer className="border-t border-border bg-primary text-primary-foreground/80">
        <div className="mx-auto flex w-full max-w-[1480px] flex-col items-start justify-between gap-1 px-4 py-4 text-xs sm:flex-row sm:items-center sm:px-6">
          <span>Notarity Lens. The document becomes the booking path.</span>
          <span>Nothing is submitted until you confirm.</span>
        </div>
      </footer>
    </div>
  );
}
