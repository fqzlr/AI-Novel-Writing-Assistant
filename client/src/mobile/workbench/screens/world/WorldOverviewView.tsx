import { useState } from "react";
import { BookOpen, Castle, ChevronDown, GitBranch, MapPinned, Sparkles } from "lucide-react";
import type { WorldStructuredData } from "@ai-novel/shared/types/world";
import { useTranslation } from "@/i18n";
import { MobileBlock, compactText, listPreview } from "./worldMobileUi";

interface WorldOverviewViewProps {
  summary?: string;
  sections: Array<{ key: string; title: string; content: string }>;
  structure?: WorldStructuredData;
  onEditHandbook: () => void;
  onOpenLayers: () => void;
}

export function WorldOverviewView({
  summary,
  sections,
  structure,
  onEditHandbook,
  onOpenLayers,
}: WorldOverviewViewProps) {
  const { t } = useTranslation("mobile");
  const [excerptsOpen, setExcerptsOpen] = useState(false);
  const profile = structure?.profile;

  if (!structure) {
    return (
      <div className="space-y-5">
        <section className="rounded-2xl bg-muted/40 p-4">
          <p className="text-[15px] font-medium leading-6 text-foreground">
            {compactText(summary, t("worldOverviewEmptyTitle"), 160)}
          </p>
          <p className="mt-1.5 text-[12.5px] leading-[1.7] text-muted-foreground">
            {t("worldOverviewEmptyDescription")}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onEditHandbook}
              className="h-10 rounded-xl bg-primary px-4 text-[13px] font-medium text-primary-foreground active:opacity-85"
            >
              {t("worldEditHandbook")}
            </button>
            <button
              type="button"
              onClick={onOpenLayers}
              className="h-10 rounded-xl bg-background px-4 text-[13px] font-medium text-foreground active:bg-muted"
            >
              {t("worldBuildWithAi")}
            </button>
          </div>
        </section>

        {sections.length > 0 ? (
          <MobileBlock label={t("worldExistingExcerpts")}>
            <div className="space-y-3">
              {sections.map((section) => (
                <div key={section.key}>
                  <p className="text-[12.5px] font-medium text-foreground">{section.title}</p>
                  <p className="mt-1 line-clamp-4 whitespace-pre-wrap text-[12.5px] leading-[1.7] text-muted-foreground">
                    {section.content}
                  </p>
                </div>
              ))}
            </div>
          </MobileBlock>
        ) : null}
      </div>
    );
  }

  const coreRules = listPreview(
    structure.rules.axioms.map((rule) => [rule.name, rule.summary].filter(Boolean).join("：")),
    t("worldOverviewNoRule"),
  );
  const forces = listPreview(
    [
      ...structure.forces.map((force) => [force.name, force.summary || force.currentObjective].filter(Boolean).join("：")),
      ...structure.factions.map((faction) => [faction.name, faction.position || faction.doctrine].filter(Boolean).join("：")),
    ],
    t("worldOverviewNoForce"),
  );
  const locations = listPreview(
    structure.locations.map((location) =>
      [location.name, location.narrativeFunction || location.risk || location.summary].filter(Boolean).join("："),
    ),
    t("worldOverviewNoLocation"),
  );
  const tensions = listPreview(
    [
      profile?.coreConflict,
      ...structure.relations.forceRelations.map((relation) =>
        [relation.relation, relation.tension || relation.detail].filter(Boolean).join("："),
      ),
      ...structure.rules.sharedConsequences,
    ],
    t("worldOverviewNoTension"),
  );

  const counts = [
    t("worldRulesCount", { count: structure.rules.axioms.length }),
    t("worldForcesCount", { count: structure.forces.length + structure.factions.length }),
    t("worldLocationsCount", { count: structure.locations.length }),
    t("worldRelationsCount", {
      count: structure.relations.forceRelations.length + structure.relations.locationControls.length,
    }),
  ];

  return (
    <div className="space-y-6">
      <section className="rounded-2xl bg-muted/40 p-4">
        <div className="flex flex-wrap gap-1.5">
          {profile?.tone ? (
            <span className="rounded-full bg-primary/[0.08] px-2.5 py-0.5 text-[11px] text-primary">{profile.tone}</span>
          ) : null}
          {profile?.themes?.slice(0, 3).map((theme) => (
            <span key={theme} className="rounded-full bg-background/70 px-2.5 py-0.5 text-[11px] text-muted-foreground">
              {theme}
            </span>
          ))}
        </div>
        <p className="mt-3 text-[16px] font-semibold leading-[1.55] text-foreground">
          {compactText(profile?.identity || profile?.summary, summary ?? t("worldOverviewEmptyTitle"), 140)}
        </p>
        <p className="mt-2 text-[13px] leading-[1.75] text-muted-foreground">
          {compactText(profile?.summary, t("worldSummaryEmpty"), 280)}
        </p>
        <p className="mt-2 text-[13px] leading-[1.75] text-foreground">
          {compactText(profile?.coreConflict, t("worldConflictEmpty"), 200)}
        </p>
        <p className="mt-3 border-t border-border/40 pt-3 text-[11.5px] text-muted-foreground">{counts.join(" · ")}</p>
      </section>

      <MobileBlock label={t("worldPowerAndRules")} description={t("worldSectionRulesDesc")}>
        <div className="space-y-2">
          {coreRules.map((item) => (
            <p key={item} className="flex gap-2 text-[13px] leading-[1.7] text-foreground">
              <Sparkles className="mt-[3px] h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />
              <span className="min-w-0">{item}</span>
            </p>
          ))}
        </div>
      </MobileBlock>

      <MobileBlock label={t("worldSectionForces")} description={t("worldSectionForcesDesc")}>
        <div className="space-y-2">
          {forces.map((item) => (
            <p key={item} className="flex gap-2 text-[13px] leading-[1.7] text-foreground">
              <Castle className="mt-[3px] h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />
              <span className="min-w-0">{item}</span>
            </p>
          ))}
        </div>
      </MobileBlock>

      <MobileBlock label={t("worldSectionLocations")} description={t("worldSectionLocationsDesc")}>
        <div className="space-y-2">
          {locations.map((item) => (
            <p key={item} className="flex gap-2 text-[13px] leading-[1.7] text-foreground">
              <MapPinned className="mt-[3px] h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />
              <span className="min-w-0">{item}</span>
            </p>
          ))}
        </div>
      </MobileBlock>

      <MobileBlock label={t("worldSectionRelations")} description={t("worldSectionRelationsDesc")}>
        <div className="space-y-2">
          {tensions.map((item) => (
            <p key={item} className="flex gap-2 text-[13px] leading-[1.7] text-foreground">
              <GitBranch className="mt-[3px] h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />
              <span className="min-w-0">{item}</span>
            </p>
          ))}
        </div>
      </MobileBlock>

      <MobileBlock label={t("worldPriorities")}>
        <p className="text-[13px] leading-[1.7] text-foreground">
          {compactText(structure.rules.summary, t("worldRulesSummaryEmpty"), 200)}
        </p>
        {structure.rules.taboo.length > 0 ? (
          <p className="mt-2 text-[12.5px] leading-[1.7] text-muted-foreground">
            {t("worldTaboo")} · {structure.rules.taboo.slice(0, 3).join(" / ")}
          </p>
        ) : null}
      </MobileBlock>

      {sections.length > 0 ? (
        <section className="space-y-2">
          <button
            type="button"
            aria-expanded={excerptsOpen}
            onClick={() => setExcerptsOpen((open) => !open)}
            className="flex w-full items-center justify-between gap-2 rounded-2xl bg-muted/40 px-4 py-3 text-left active:bg-muted/60"
          >
            <span className="flex items-center gap-2 text-[13.5px] font-medium text-foreground">
              <BookOpen className="h-4 w-4 text-primary" aria-hidden />
              {t("worldExistingExcerpts")}
            </span>
            <ChevronDown
              className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${excerptsOpen ? "rotate-180" : ""}`}
              aria-hidden
            />
          </button>
          {excerptsOpen ? (
            <div className="space-y-3 rounded-2xl bg-muted/40 p-4">
              {sections.map((section) => (
                <div key={section.key}>
                  <p className="text-[12.5px] font-medium text-foreground">{section.title}</p>
                  <p className="mt-1 line-clamp-5 whitespace-pre-wrap text-[12.5px] leading-[1.7] text-muted-foreground">
                    {section.content}
                  </p>
                </div>
              ))}
            </div>
          ) : null}
        </section>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onEditHandbook}
          className="h-10 rounded-xl bg-primary px-4 text-[13px] font-medium text-primary-foreground active:opacity-85"
        >
          {t("worldEditHandbook")}
        </button>
        <button
          type="button"
          onClick={onOpenLayers}
          className="h-10 rounded-xl bg-muted/50 px-4 text-[13px] font-medium text-foreground active:bg-muted"
        >
          {t("worldBuildWithAi")}
        </button>
      </div>
    </div>
  );
}
