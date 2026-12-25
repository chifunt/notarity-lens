import type { ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { Check } from "lucide-react";
import { cn } from "@/lib/cn";
import { DONE_PATH, steps } from "../steps";
import { useLensStore } from "../store";

function Stepper() {
  const { pathname } = useLocation();
  const done = pathname === DONE_PATH;
  const current = done
    ? steps.length
    : Math.max(
        0,
        steps.findIndex((step) => step.path === pathname),
      );
  const label = steps[current]?.label;

  return (
    <nav aria-label="Progress" className="min-w-0 flex-1">
      <p className="text-right text-xs leading-4 text-muted-foreground lg:hidden">
        {label ? (
          <>
            <span className="block whitespace-nowrap">
              Step {current + 1} of {steps.length}
            </span>
            <span className="block whitespace-nowrap font-medium text-foreground">{label}</span>
          </>
        ) : (
          "Done"
        )}
      </p>
      <ol className="hidden items-center justify-center gap-1 lg:flex">
        {steps.map((step, index) => {
          const passed = index < current;
          const active = index === current;
          const content = (
            <>
              <span
                aria-hidden="true"
                className={cn(
                  "flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold",
                  active && "bg-primary text-primary-foreground",
                  passed && "bg-primary/10 text-primary",
                  !active && !passed && "bg-muted text-muted-foreground",
                )}
              >
                {passed ? <Check className="h-3.5 w-3.5" /> : index + 1}
              </span>
              <span
                className={cn(
                  "text-sm",
                  active ? "font-semibold text-foreground" : "text-muted-foreground",
                )}
              >
                {step.label}
              </span>
            </>
          );
          return (
            <li key={step.path} className="flex items-center gap-1">
              {index > 0 ? (
                <span aria-hidden="true" className="mx-1 h-px w-5 bg-border lg:w-8" />
              ) : null}
              {passed && !done ? (
                <Link
                  to={step.path}
                  className="flex items-center gap-2 rounded-md px-1.5 py-1 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  {content}
                </Link>
              ) : (
                <span
                  aria-current={active ? "step" : undefined}
                  className="flex items-center gap-2 px-1.5 py-1"
                >
                  {content}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** Says who read the documents and that nothing is sent, so the demo never overclaims. */
function DemoNote() {
  const engine = useLensStore((state) => state.engine);
  const inBrowser =
    useLensStore((state) => state.readerChoice === "rules") ||
    engine.runtime === "browser";
  const reader =
    engine.reader.kind === "llm"
      ? `Read by ${engine.reader.model ?? "a language model"}, quotes checked.`
      : inBrowser
        ? "Your documents are read in this browser and never uploaded."
        : "Read by the rule-based reader.";
  return (
    <span
      title={`${reader} No booking is sent to Notarity.`}
      className="shrink-0 rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground"
    >
      Demo<span className="hidden xl:inline">: no booking is sent</span>
    </span>
  );
}

export function AppShell({
  children,
  bar,
}: {
  children: ReactNode;
  /** The step's actions, kept at the bottom of the window. */
  bar?: ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex w-full max-w-[1400px] items-center gap-4 px-4 py-3 sm:px-6">
          <Link
            to="/"
            className="flex shrink-0 items-center gap-2 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <img
              src={`${import.meta.env.BASE_URL}notarity-logo-name.svg`}
              alt="Notarity"
              className="h-6 w-auto sm:h-7"
            />
            <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
              Lens
            </span>
          </Link>
          <Stepper />
          <DemoNote />
        </div>
      </header>
      <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 sm:px-6 sm:py-8">
        {children}
      </main>
      {bar ? (
        <div className="sticky bottom-0 z-10 border-t border-border bg-card">
          <div className="mx-auto flex w-full max-w-[1400px] flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 sm:px-6">
            {bar}
          </div>
        </div>
      ) : (
        <footer className="border-t border-border">
          <p className="mx-auto w-full max-w-[1400px] px-4 py-4 text-xs text-muted-foreground sm:px-6">
            A prototype built for Notarity's challenge at START Hack Vienna 2026. Not an
            official Notarity product.{" "}
            <a
              href="https://github.com/chifunt/notarity-lens"
              className="font-medium text-foreground underline underline-offset-2"
            >
              Source on GitHub
            </a>
          </p>
        </footer>
      )}
    </div>
  );
}
