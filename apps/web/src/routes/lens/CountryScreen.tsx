import { useNavigate } from "react-router-dom";
import { Home, Landmark, Truck } from "lucide-react";
import { cn } from "@/lib/cn";
import { StatusBadge } from "@/features/lens/components/StatusBadge";
import { formatCountry, homeCountry, shippingCountry } from "@/features/lens/display";
import { useLensStore } from "@/features/lens/store";
import type { FieldStatus, LensFixture } from "@/features/lens/types";
import { ContinueButton, FieldList, RequireFixture, ScreenFrame } from "./shared";

/**
 * The three countries a booking can involve, side by side. This is the
 * distinction the standard form's single "destination country" field hides.
 */
function CountryRoles({ fixture }: { fixture: LensFixture }) {
  const use = fixture.inference.countryOfUse;
  const home = homeCountry(fixture);
  const shipping = shippingCountry(fixture);
  const wantsHardCopy = fixture.inference.hardCopy?.value === true;

  const roles: Array<{
    icon: typeof Home;
    label: string;
    value: string;
    note: string;
    status?: FieldStatus;
    primary?: boolean;
  }> = [
    {
      icon: Landmark,
      label: "Country of use",
      value: formatCountry(use.value),
      note: "Where an authority, bank, court or registry will accept the document. This decides the booking.",
      status: use.status,
      primary: true,
    },
    {
      icon: Home,
      label: "Where you live",
      value: home ? formatCountry(home) : "Not known yet",
      note: "Used for billing only.",
    },
    {
      icon: Truck,
      label: "Where the original is sent",
      value: wantsHardCopy ? (shipping ? formatCountry(shipping) : "Address needed") : "No paper original",
      note: wantsHardCopy ? "Where the hard copy is delivered." : "The notarised document is delivered digitally.",
    },
  ];

  return (
    <div className="grid gap-3 md:grid-cols-3">
      {roles.map((role) => (
        <article
          key={role.label}
          className={cn(
            "lens-card-motion rounded-xl border p-4 shadow-[var(--shadow-card)]",
            role.primary ? "border-primary/40 bg-primary/5" : "border-border bg-card",
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <role.icon className="h-4 w-4" aria-hidden="true" />
            </span>
            {role.status ? <StatusBadge status={role.status} /> : null}
          </div>
          <p className="mt-3 text-xs font-medium uppercase text-muted-foreground">{role.label}</p>
          <p className="mt-1 text-xl font-semibold text-foreground">{role.value}</p>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">{role.note}</p>
        </article>
      ))}
    </div>
  );
}

export function CountryScreen() {
  const navigate = useNavigate();
  const confirmFields = useLensStore((state) => state.confirmFields);
  const blockers = useLensStore((state) => state.blockers);
  const blocked = blockers.some((blocker) => blocker.field === "countryOfUse");

  return (
    <RequireFixture>
      {(fixture) => {
        const use = fixture.inference.countryOfUse;
        const undecided = use.value === "" || use.status === "conflict" || use.status === "missing";
        return (
          <ScreenFrame
            receipt
            railAction={
              <ContinueButton
                disabled={undecided && blocked}
                onClick={() => {
                  void confirmFields(["countryOfUse", "billingAddress"]);
                  navigate("/lens/plan");
                }}
              >
                {undecided ? "Continue" : `Confirm ${formatCountry(use.value)}`}
              </ContinueButton>
            }
          >
            <div className="mx-auto grid max-w-4xl gap-5">
              <div>
                <h1 className="text-3xl font-semibold text-foreground">
                  Where will this notarised document be used?
                </h1>
                <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
                  This can be different from where you live, where you pay from, or where the paper
                  original is shipped. Only the country of use decides which notarisation you need.
                </p>
              </div>
              <CountryRoles fixture={fixture} />
              <section className="grid gap-3">
                <FieldList
                  fixture={fixture}
                  keys={["countryOfUse", "billingAddress"]}
                  required={["countryOfUse", "billingAddress"]}
                  onEvidenceSelect={() => navigate("/lens/evidence")}
                />
              </section>
            </div>
          </ScreenFrame>
        );
      }}
    </RequireFixture>
  );
}
