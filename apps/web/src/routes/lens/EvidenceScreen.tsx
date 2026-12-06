import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { EvidencePanel } from "@/features/lens/components/EvidencePanel";
import type { EvidenceRef } from "@/features/lens/types";
import { ContinueButton, FieldList, RequireFixture, ScreenFrame } from "./shared";

export function EvidenceScreen() {
  const navigate = useNavigate();
  const [active, setActive] = useState<EvidenceRef>();

  return (
    <RequireFixture>
      {(fixture) => {
        const groups = [
          {
            title: "Country and route",
            keys: ["countryOfUse", "recommendedProduct", "requiredCompanionDocument", "apostille", "hardCopy"],
            required: ["countryOfUse", "recommendedProduct"],
          },
          {
            title: "People and addresses",
            keys: [
              "participant",
              "participantAmbiguity",
              "participantEmail",
              "participantPhone",
              "billingAddress",
              "shippingAddress",
            ],
            required: ["participant", "participantEmail", "participantPhone", "billingAddress"],
          },
        ];

        return (
          <ScreenFrame>
            <div className="grid gap-6 xl:grid-cols-[minmax(24rem,1fr)_minmax(24rem,1fr)]">
              <div className="xl:sticky xl:top-6 xl:self-start">
                <EvidencePanel
                  inference={fixture.inference}
                  documents={fixture.documents}
                  activeDocumentId={active?.documentId}
                  activeEvidenceId={active?.id}
                  onDocumentChange={() => setActive(undefined)}
                  onEvidenceSelect={setActive}
                />
              </div>

              <div className="grid content-start gap-5">
                <div className="rounded-xl border border-border bg-card p-5 shadow-[var(--shadow-card)]">
                  <h1 className="text-3xl font-semibold text-foreground">Check what we read</h1>
                  <p className="mt-2 text-sm leading-6 text-muted-foreground">
                    Each detail shows the passage it comes from. Select a quote to see it in the
                    document. Correct anything that is wrong and add what the documents do not say.
                  </p>
                </div>

                {groups.map((group) => (
                  <section key={group.title} className="grid gap-3">
                    <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                      {group.title}
                    </h2>
                    <FieldList
                      fixture={fixture}
                      keys={group.keys}
                      required={group.required}
                      activeEvidenceId={active?.id}
                      onEvidenceSelect={setActive}
                    />
                  </section>
                ))}

                <div className="rounded-xl border border-border bg-card p-4 shadow-[var(--shadow-card)]">
                  <ContinueButton onClick={() => navigate("/lens/country")} />
                </div>
              </div>
            </div>
          </ScreenFrame>
        );
      }}
    </RequireFixture>
  );
}
