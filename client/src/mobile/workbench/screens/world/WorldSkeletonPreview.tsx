import { useState } from "react";
import { ChevronDown } from "lucide-react";
import type { WorldSkeletonGenerationPayload } from "@ai-novel/shared/types/worldWizard";
import { useTranslation } from "@/i18n";
import type { ParseKeys } from "i18next";
import { MobileBlock } from "./worldMobileUi";

type SectionKey = "rules" | "forces" | "locations" | "relations" | "routes" | "entries";

function buildSections(
  skeleton: WorldSkeletonGenerationPayload,
): Array<{ key: SectionKey; labelKey: ParseKeys<"mobile">; items: string[] }> {
  const structure = skeleton.structuredData;
  const forceName = new Map(structure.forces.map((item) => [item.id, item.name]));
  const locationName = new Map(structure.locations.map((item) => [item.id, item.name]));

  return [
    {
      key: "rules",
      labelKey: "worldPreviewRules",
      items: structure.rules.axioms.map((item) =>
        [item.name, item.summary, item.cost, item.boundary].filter(Boolean).join(" · "),
      ),
    },
    {
      key: "forces",
      labelKey: "worldPreviewForces",
      items: structure.forces.map((item) =>
        [item.name, item.type, item.currentObjective, item.pressure].filter(Boolean).join(" · "),
      ),
    },
    {
      key: "locations",
      labelKey: "worldPreviewLocations",
      items: structure.locations.map((item) =>
        [item.name, item.type, item.terrain, item.storyRelevance || item.narrativeFunction]
          .filter(Boolean)
          .join(" · "),
      ),
    },
    {
      key: "relations",
      labelKey: "worldPreviewRelations",
      items: structure.relations.forceRelations.map((item) =>
        [
          forceName.get(item.sourceForceId) ?? item.sourceForceId,
          item.relation,
          forceName.get(item.targetForceId) ?? item.targetForceId,
          item.tension,
        ].filter(Boolean).join(" "),
      ),
    },
    {
      key: "routes",
      labelKey: "worldPreviewRoutes",
      items: (structure.relations.locationConnections ?? []).map((item) =>
        [
          locationName.get(item.sourceLocationId) ?? item.sourceLocationId,
          item.connectionType,
          locationName.get(item.targetLocationId) ?? item.targetLocationId,
          item.distanceHint,
        ].filter(Boolean).join(" "),
      ),
    },
    {
      key: "entries",
      labelKey: "worldPreviewEntries",
      items: skeleton.storyEntrySuggestions.map((item) =>
        [item.title, item.description, item.firstConflict].filter(Boolean).join(" · "),
      ),
    },
  ];
}

export function WorldSkeletonPreview({ skeleton }: { skeleton: WorldSkeletonGenerationPayload }) {
  const { t } = useTranslation("mobile");
  const [open, setOpen] = useState<SectionKey | null>("rules");
  const sections = buildSections(skeleton);
  const completeness = Math.round(skeleton.assessment.completenessScore);

  return (
    <>
      <section className="rounded-2xl bg-muted/40 p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-[17px] font-semibold leading-6 text-foreground">{skeleton.concept.name}</h2>
            <p className="mt-1 text-[12.5px] leading-[1.65] text-muted-foreground">
              {skeleton.concept.oneSentence}
            </p>
          </div>
          <span className="shrink-0 rounded-full bg-background/80 px-2 py-0.5 text-[11px] tabular-nums text-muted-foreground">
            {t("worldPreviewCompleteness", { score: completeness })}
          </span>
        </div>

        <dl className="mt-3 space-y-2">
          <div>
            <dt className="text-[11px] text-muted-foreground">{t("worldPreviewReaderImpression")}</dt>
            <dd className="mt-0.5 text-[12.5px] leading-[1.6] text-foreground/85">
              {skeleton.concept.readerImpression || t("worldPreviewEmpty")}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] text-muted-foreground">{t("worldPreviewGenrePromise")}</dt>
            <dd className="mt-0.5 text-[12.5px] leading-[1.6] text-foreground/85">
              {skeleton.concept.genrePromise || t("worldPreviewEmpty")}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] text-muted-foreground">{t("worldPreviewReadiness")}</dt>
            <dd className="mt-0.5 text-[12.5px] leading-[1.6] text-foreground/85">
              {skeleton.assessment.readyForNovelUse ? t("worldPreviewReady") : t("worldPreviewNotReady")}
            </dd>
          </div>
        </dl>
      </section>

      {skeleton.assessment.missingParts.length > 0 ? (
        <section className="rounded-2xl bg-amber-500/[0.09] p-4">
          <h3 className="text-[11px] font-medium tracking-[0.16em] text-amber-700 dark:text-amber-400">
            {t("worldPreviewMissing")}
          </h3>
          <ul className="mt-2 space-y-1.5">
            {skeleton.assessment.missingParts.map((item, index) => (
              <li key={`${item.area}-${index}`} className="text-[12.5px] leading-[1.65] text-foreground/85">
                <span className="font-medium">{item.issue}</span>
                {item.suggestedAction ? ` · ${item.suggestedAction}` : ""}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <MobileBlock label={t("worldPreviewSections")} description={t("worldPreviewSectionsHint")}>
        <div className="divide-y divide-border/50">
          {sections.map((section) => {
            const expanded = open === section.key;
            return (
              <div key={section.key} className="py-0.5">
                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={() => setOpen(expanded ? null : section.key)}
                  className="flex w-full items-center gap-2 py-2.5 text-left focus-visible:outline-none"
                >
                  <span className="min-w-0 flex-1 truncate text-[13.5px] text-foreground">{t(section.labelKey, { defaultValue: "" })}</span>
                  <span className="shrink-0 text-[11.5px] tabular-nums text-muted-foreground">
                    {t("worldItemsCount", { count: section.items.length })}
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-muted-foreground/60 transition-transform ${expanded ? "rotate-180" : ""}`}
                    aria-hidden
                  />
                </button>
                {expanded ? (
                  <ul className="mobile-sheet-in space-y-1.5 pb-3 pl-0.5">
                    {section.items.length > 0 ? (
                      section.items.map((item, index) => (
                        <li
                          key={`${section.key}-${index}`}
                          className="rounded-lg bg-background/70 px-3 py-2 text-[12.5px] leading-[1.65] text-foreground/85"
                        >
                          {item}
                        </li>
                      ))
                    ) : (
                      <li className="text-[12px] text-muted-foreground">{t("worldPreviewEmpty")}</li>
                    )}
                  </ul>
                ) : null}
              </div>
            );
          })}
        </div>
      </MobileBlock>
    </>
  );
}
