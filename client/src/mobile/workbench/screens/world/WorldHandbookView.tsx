import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { ParseKeys } from "i18next";
import {
  Castle,
  ChevronRight,
  GitBranch,
  MapPinned,
  Pencil,
  Plus,
  ScrollText,
  Sparkles,
  WandSparkles,
} from "lucide-react";
import type {
  WorldBindingSupport,
  WorldForce,
  WorldLocation,
  WorldRule,
  WorldStructuredData,
  WorldStructureSectionKey,
} from "@ai-novel/shared/types/world";
import type { WorldStructurePayload } from "@/api/world";
import { backfillWorldStructure, generateWorldStructure, updateWorldStructure } from "@/api/world";
import { queryKeys } from "@/api/queryKeys";
import { useLLMStore } from "@/store/llmStore";
import { useTranslation } from "@/i18n";
import { MobileEmpty } from "../../components/MobileEmpty";
import { MobileSkeleton } from "../../components/MobileSkeleton";
import {
  listToText,
  makeId,
  removeItem,
  textToList,
  updateItem,
} from "@/pages/worlds/components/workspace/handbook/handbookEditorUtils";
import {
  MOBILE_INPUT_CLASS,
  MOBILE_TEXTAREA_CLASS,
  MobileChoiceChip,
  MobileChoiceRow,
  MobileField,
  MobileSaveBar,
  MobileSubHeader,
  compactText,
} from "./worldMobileUi";

type Draft = { structure: WorldStructuredData; bindingSupport: WorldBindingSupport };
type EditableSection = "rules" | "forces" | "locations" | "relations";

interface WorldHandbookViewProps {
  worldId: string;
  payload?: WorldStructurePayload;
  loading: boolean;
  invalidate: () => Promise<void>;
  onOpenLayers: () => void;
  onOpenDeepening: () => void;
  onDirtyChange?: (dirty: boolean) => void;
}

const AI_SECTIONS: Array<{ key: WorldStructureSectionKey; labelKey: ParseKeys<"mobile"> }> = [
  { key: "profile", labelKey: "worldSectionProfile" },
  { key: "rules", labelKey: "worldSectionRules" },
  { key: "factions", labelKey: "worldSectionForces" },
  { key: "locations", labelKey: "worldSectionLocations" },
  { key: "relations", labelKey: "worldSectionRelations" },
];

export function WorldHandbookView({
  worldId,
  payload,
  loading,
  invalidate,
  onOpenLayers,
  onOpenDeepening,
  onDirtyChange,
}: WorldHandbookViewProps) {
  const { t } = useTranslation("mobile");
  const llm = useLLMStore();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [editingSection, setEditingSection] = useState<EditableSection | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [activeAiSection, setActiveAiSection] = useState<WorldStructureSectionKey>("profile");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    onDirtyChange?.(draft !== null);
  }, [draft, onDirtyChange]);

  const current: Draft | null =
    draft ??
    (payload?.structure
      ? { structure: payload.structure, bindingSupport: payload.bindingSupport }
      : null);

  const saveMutation = useMutation({
    mutationFn: (next: Draft) => updateWorldStructure(worldId, next),
    onSuccess: async (response) => {
      if (response.data) {
        queryClient.setQueryData(queryKeys.worlds.structure(worldId), {
          ...response,
          data: {
            worldId,
            hasStructuredData: true,
            structure: response.data.structure,
            bindingSupport: response.data.bindingSupport,
          },
        });
      }
      setDraft(null);
      await invalidate();
    },
  });

  const backfillMutation = useMutation({
    mutationFn: () =>
      backfillWorldStructure(worldId, { provider: llm.provider, model: llm.model }),
    onSuccess: async (response) => {
      if (response.data) {
        setDraft({ structure: response.data.structure, bindingSupport: response.data.bindingSupport });
      }
      await invalidate();
    },
  });

  const generateMutation = useMutation({
    mutationFn: (input: { section: WorldStructureSectionKey; next: Draft }) =>
      generateWorldStructure(worldId, {
        section: input.section,
        structure: input.next.structure,
        bindingSupport: input.next.bindingSupport,
        provider: llm.provider,
        model: llm.model,
      }),
    onSuccess: async (response) => {
      if (response.data) {
        setDraft({ structure: response.data.structure, bindingSupport: response.data.bindingSupport });
      }
      await invalidate();
    },
  });

  const updateStructure = (updater: (structure: WorldStructuredData) => WorldStructuredData) => {
    if (!current) {
      return;
    }
    setDraft({ structure: updater(current.structure), bindingSupport: current.bindingSupport });
  };

  const runBackfill = async () => {
    setError(null);
    try {
      await backfillMutation.mutateAsync();
    } catch {
      setError(t("worldHandbookBackfillFailed"));
    }
  };

  const runSave = async () => {
    if (!current) {
      return;
    }
    setError(null);
    try {
      await saveMutation.mutateAsync(current);
    } catch {
      setError(t("worldSaveFailed"));
    }
  };

  const runGenerate = async () => {
    if (!current) {
      return;
    }
    setError(null);
    try {
      await generateMutation.mutateAsync({ section: activeAiSection, next: current });
    } catch {
      setError(t("worldAiFailed"));
    }
  };

  if (loading && !current) {
    return <MobileSkeleton rows={3} />;
  }

  if (!current) {
    return (
      <MobileEmpty
        icon={<ScrollText aria-hidden />}
        title={t("worldHandbookEmptyTitle")}
        description={t("worldHandbookEmptyDescription")}
        action={
          <button
            type="button"
            onClick={() => void runBackfill()}
            disabled={backfillMutation.isPending}
            className="h-11 rounded-xl bg-primary px-5 text-[14px] font-medium text-primary-foreground transition-opacity active:opacity-85 disabled:opacity-60"
          >
            {backfillMutation.isPending ? t("worldHandbookBackfilling") : t("worldHandbookBackfill")}
          </button>
        }
      />
    );
  }

  const structure = current.structure;
  const profile = structure.profile;
  const sectionLabels: Record<EditableSection, { title: string; description: string; icon: typeof ScrollText; count: number; preview: string }> = {
    rules: {
      title: t("worldSectionRules"),
      description: t("worldSectionRulesDesc"),
      icon: ScrollText,
      count: structure.rules.axioms.length,
      preview: compactText(
        structure.rules.summary || structure.rules.axioms.map((rule) => rule.name).filter(Boolean).join(" / "),
        t("worldSectionRulesEmpty"),
        70,
      ),
    },
    forces: {
      title: t("worldSectionForces"),
      description: t("worldSectionForcesDesc"),
      icon: Castle,
      count: structure.forces.length,
      preview: compactText(
        structure.forces.map((force) => force.name).filter(Boolean).join(" / "),
        t("worldSectionForcesEmpty"),
        70,
      ),
    },
    locations: {
      title: t("worldSectionLocations"),
      description: t("worldSectionLocationsDesc"),
      icon: MapPinned,
      count: structure.locations.length,
      preview: compactText(
        structure.locations.map((location) => location.name).filter(Boolean).join(" / "),
        t("worldSectionLocationsEmpty"),
        70,
      ),
    },
    relations: {
      title: t("worldSectionRelations"),
      description: t("worldSectionRelationsDesc"),
      icon: GitBranch,
      count: structure.relations.forceRelations.length,
      preview: compactText(
        structure.profile.coreConflict || structure.relations.forceRelations.map((item) => item.relation).join(" / "),
        t("worldSectionRelationsEmpty"),
        70,
      ),
    },
  };

  if (editingSection) {
    const meta = sectionLabels[editingSection];
    return (
      <div className="space-y-5">
        <MobileSubHeader
          title={meta.title}
          description={meta.description}
          onBack={() => setEditingSection(null)}
          backLabel={t("worldBackToHandbook")}
        />
        {error ? <p role="alert" className="rounded-xl bg-destructive/[0.06] px-3.5 py-2.5 text-[12.5px] text-destructive">{error}</p> : null}

        {editingSection === "rules" ? (
          <div className="space-y-4">
            <MobileField label={t("worldRulesSummary")} hint={t("worldRulesSummaryHint")}>
              <textarea
                value={structure.rules.summary}
                onChange={(event) =>
                  updateStructure((prev) => ({ ...prev, rules: { ...prev.rules, summary: event.target.value } }))
                }
                rows={3}
                className={MOBILE_TEXTAREA_CLASS}
              />
            </MobileField>
            {structure.rules.axioms.map((rule: WorldRule, index) => (
              <div key={rule.id || index} className="space-y-3 rounded-2xl bg-muted/40 p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-muted-foreground">
                    {t("worldRuleLabel", { index: index + 1 })}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      updateStructure((prev) => ({ ...prev, rules: { ...prev.rules, axioms: removeItem(prev.rules.axioms, index) } }))
                    }
                    className="-mr-1 h-8 rounded-full px-3 text-[12.5px] text-muted-foreground active:bg-background/70"
                  >
                    {t("worldRemove")}
                  </button>
                </div>
                <MobileField label={t("worldRuleName")}>
                  <input
                    value={rule.name}
                    onChange={(event) =>
                      updateStructure((prev) => ({
                        ...prev,
                        rules: { ...prev.rules, axioms: updateItem(prev.rules.axioms, index, { name: event.target.value }) },
                      }))
                    }
                    placeholder={t("worldRuleNamePlaceholder")}
                    className={MOBILE_INPUT_CLASS}
                  />
                </MobileField>
                <MobileField label={t("worldRuleMeaning")}>
                  <textarea
                    value={rule.summary}
                    onChange={(event) =>
                      updateStructure((prev) => ({
                        ...prev,
                        rules: { ...prev.rules, axioms: updateItem(prev.rules.axioms, index, { summary: event.target.value }) },
                      }))
                    }
                    rows={3}
                    placeholder={t("worldRuleMeaningPlaceholder")}
                    className={MOBILE_TEXTAREA_CLASS}
                  />
                </MobileField>
                <MobileField label={t("worldRuleCost")}>
                  <input
                    value={rule.cost}
                    onChange={(event) =>
                      updateStructure((prev) => ({
                        ...prev,
                        rules: { ...prev.rules, axioms: updateItem(prev.rules.axioms, index, { cost: event.target.value }) },
                      }))
                    }
                    placeholder={t("worldRuleCostPlaceholder")}
                    className={MOBILE_INPUT_CLASS}
                  />
                </MobileField>
                <MobileField label={t("worldRuleBoundary")}>
                  <input
                    value={rule.boundary}
                    onChange={(event) =>
                      updateStructure((prev) => ({
                        ...prev,
                        rules: { ...prev.rules, axioms: updateItem(prev.rules.axioms, index, { boundary: event.target.value }) },
                      }))
                    }
                    placeholder={t("worldRuleBoundaryPlaceholder")}
                    className={MOBILE_INPUT_CLASS}
                  />
                </MobileField>
              </div>
            ))}
            <AddButton
              label={t("worldRuleAdd")}
              onClick={() =>
                updateStructure((prev) => ({
                  ...prev,
                  rules: {
                    ...prev.rules,
                    axioms: [
                      ...prev.rules.axioms,
                      { id: makeId("rule", prev.rules.axioms.length), name: "", summary: "", cost: "", boundary: "", enforcement: "" },
                    ],
                  },
                }))
              }
            />
          </div>
        ) : null}

        {editingSection === "forces" ? (
          <div className="space-y-4">
            {structure.forces.map((force: WorldForce, index) => (
              <div key={force.id || index} className="space-y-3 rounded-2xl bg-muted/40 p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-muted-foreground">
                    {t("worldForceLabel", { index: index + 1 })}
                  </span>
                  <button
                    type="button"
                    onClick={() => updateStructure((prev) => ({ ...prev, forces: removeItem(prev.forces, index) }))}
                    className="-mr-1 h-8 rounded-full px-3 text-[12.5px] text-muted-foreground active:bg-background/70"
                  >
                    {t("worldRemove")}
                  </button>
                </div>
                <MobileField label={t("worldForceName")}>
                  <input
                    value={force.name}
                    onChange={(event) =>
                      updateStructure((prev) => ({ ...prev, forces: updateItem(prev.forces, index, { name: event.target.value }) }))
                    }
                    className={MOBILE_INPUT_CLASS}
                  />
                </MobileField>
                <MobileField label={t("worldForceType")}>
                  <input
                    value={force.type}
                    onChange={(event) =>
                      updateStructure((prev) => ({ ...prev, forces: updateItem(prev.forces, index, { type: event.target.value }) }))
                    }
                    placeholder={t("worldForceTypePlaceholder")}
                    className={MOBILE_INPUT_CLASS}
                  />
                </MobileField>
                <MobileField label={t("worldForceSummary")}>
                  <textarea
                    value={force.summary}
                    onChange={(event) =>
                      updateStructure((prev) => ({ ...prev, forces: updateItem(prev.forces, index, { summary: event.target.value }) }))
                    }
                    rows={3}
                    className={MOBILE_TEXTAREA_CLASS}
                  />
                </MobileField>
                <MobileField label={t("worldForceObjective")}>
                  <input
                    value={force.currentObjective}
                    onChange={(event) =>
                      updateStructure((prev) => ({
                        ...prev,
                        forces: updateItem(prev.forces, index, { currentObjective: event.target.value }),
                      }))
                    }
                    className={MOBILE_INPUT_CLASS}
                  />
                </MobileField>
                <MobileField label={t("worldForcePressure")}>
                  <input
                    value={force.pressure}
                    onChange={(event) =>
                      updateStructure((prev) => ({ ...prev, forces: updateItem(prev.forces, index, { pressure: event.target.value }) }))
                    }
                    className={MOBILE_INPUT_CLASS}
                  />
                </MobileField>
              </div>
            ))}
            <AddButton
              label={t("worldForceAdd")}
              onClick={() =>
                updateStructure((prev) => ({
                  ...prev,
                  forces: [
                    ...prev.forces,
                    {
                      id: makeId("force", prev.forces.length),
                      name: "",
                      type: "",
                      factionId: null,
                      summary: "",
                      baseOfPower: "",
                      currentObjective: "",
                      pressure: "",
                      leader: null,
                      narrativeRole: "",
                    },
                  ],
                }))
              }
            />
          </div>
        ) : null}

        {editingSection === "locations" ? (
          <div className="space-y-4">
            {structure.locations.map((location: WorldLocation, index) => (
              <div key={location.id || index} className="space-y-3 rounded-2xl bg-muted/40 p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-muted-foreground">
                    {t("worldLocationLabel", { index: index + 1 })}
                  </span>
                  <button
                    type="button"
                    onClick={() => updateStructure((prev) => ({ ...prev, locations: removeItem(prev.locations, index) }))}
                    className="-mr-1 h-8 rounded-full px-3 text-[12.5px] text-muted-foreground active:bg-background/70"
                  >
                    {t("worldRemove")}
                  </button>
                </div>
                <MobileField label={t("worldLocationName")}>
                  <input
                    value={location.name}
                    onChange={(event) =>
                      updateStructure((prev) => ({
                        ...prev,
                        locations: updateItem(prev.locations, index, { name: event.target.value }),
                      }))
                    }
                    className={MOBILE_INPUT_CLASS}
                  />
                </MobileField>
                <MobileField label={t("worldLocationTerrain")}>
                  <input
                    value={location.terrain}
                    onChange={(event) =>
                      updateStructure((prev) => ({
                        ...prev,
                        locations: updateItem(prev.locations, index, { terrain: event.target.value }),
                      }))
                    }
                    placeholder={t("worldLocationTerrainPlaceholder")}
                    className={MOBILE_INPUT_CLASS}
                  />
                </MobileField>
                <MobileField label={t("worldLocationSummary")}>
                  <textarea
                    value={location.summary}
                    onChange={(event) =>
                      updateStructure((prev) => ({
                        ...prev,
                        locations: updateItem(prev.locations, index, { summary: event.target.value }),
                      }))
                    }
                    rows={3}
                    className={MOBILE_TEXTAREA_CLASS}
                  />
                </MobileField>
                <MobileField label={t("worldLocationFunction")}>
                  <input
                    value={location.narrativeFunction}
                    onChange={(event) =>
                      updateStructure((prev) => ({
                        ...prev,
                        locations: updateItem(prev.locations, index, { narrativeFunction: event.target.value }),
                      }))
                    }
                    placeholder={t("worldLocationFunctionPlaceholder")}
                    className={MOBILE_INPUT_CLASS}
                  />
                </MobileField>
                <MobileField label={t("worldLocationRisk")}>
                  <input
                    value={location.risk}
                    onChange={(event) =>
                      updateStructure((prev) => ({
                        ...prev,
                        locations: updateItem(prev.locations, index, { risk: event.target.value }),
                      }))
                    }
                    className={MOBILE_INPUT_CLASS}
                  />
                </MobileField>
              </div>
            ))}
            <AddButton
              label={t("worldLocationAdd")}
              onClick={() =>
                updateStructure((prev) => ({
                  ...prev,
                  locations: [
                    ...prev.locations,
                    {
                      id: makeId("location", prev.locations.length),
                      name: "",
                      terrain: "",
                      summary: "",
                      narrativeFunction: "",
                      risk: "",
                      entryConstraint: "",
                      exitCost: "",
                      controllingForceIds: [],
                    },
                  ],
                }))
              }
            />
          </div>
        ) : null}

        {editingSection === "relations" ? (
          <div className="space-y-4">
            <MobileField label={t("worldCoreConflictLabel")}>
              <textarea
                value={profile.coreConflict}
                onChange={(event) =>
                  updateStructure((prev) => ({ ...prev, profile: { ...prev.profile, coreConflict: event.target.value } }))
                }
                rows={4}
                className={MOBILE_TEXTAREA_CLASS}
              />
            </MobileField>
            <MobileField label={t("worldSharedConsequences")} hint={t("worldListHint")}>
              <textarea
                value={listToText(structure.rules.sharedConsequences)}
                onChange={(event) =>
                  updateStructure((prev) => ({
                    ...prev,
                    rules: { ...prev.rules, sharedConsequences: textToList(event.target.value) },
                  }))
                }
                rows={3}
                className={MOBILE_TEXTAREA_CLASS}
              />
            </MobileField>
            <MobileField label={t("worldTaboo")} hint={t("worldListHint")}>
              <textarea
                value={listToText(structure.rules.taboo)}
                onChange={(event) =>
                  updateStructure((prev) => ({ ...prev, rules: { ...prev.rules, taboo: textToList(event.target.value) } }))
                }
                rows={3}
                className={MOBILE_TEXTAREA_CLASS}
              />
            </MobileField>
            <div className="rounded-2xl bg-primary/[0.05] p-4">
              <p className="text-[12.5px] leading-[1.7] text-muted-foreground">{t("worldRelationsNextStep")}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={onOpenDeepening}
                  className="h-9 rounded-full bg-background px-4 text-[12.5px] font-medium text-foreground active:bg-muted"
                >
                  {t("worldOpenDeepening")}
                </button>
                <button
                  type="button"
                  onClick={onOpenLayers}
                  className="h-9 rounded-full bg-background px-4 text-[12.5px] font-medium text-foreground active:bg-muted"
                >
                  {t("worldOpenLayers")}
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {draft ? (
          <MobileSaveBar
            label={t("worldUnsaved")}
            actionLabel={t("worldSaveHandbook")}
            pendingLabel={t("worldSaving")}
            pending={saveMutation.isPending}
            onSave={() => void runSave()}
          />
        ) : null}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {error ? <p role="alert" className="rounded-xl bg-destructive/[0.06] px-3.5 py-2.5 text-[12.5px] text-destructive">{error}</p> : null}

      <section className="rounded-2xl bg-muted/40 p-4">
        <div className="flex flex-wrap gap-1.5">
          <span className="rounded-full bg-primary/[0.08] px-2.5 py-0.5 text-[11px] text-primary">{t("worldImpression")}</span>
          {profile.tone ? (
            <span className="rounded-full bg-background/70 px-2.5 py-0.5 text-[11px] text-muted-foreground">{profile.tone}</span>
          ) : null}
          {profile.themes.slice(0, 3).map((theme) => (
            <span key={theme} className="rounded-full bg-background/70 px-2.5 py-0.5 text-[11px] text-muted-foreground">
              {theme}
            </span>
          ))}
        </div>

        <p className="mt-3 text-[15px] font-medium leading-6 text-foreground">
          {compactText(profile.identity, t("worldIdentityEmpty"), 120)}
        </p>
        <p className="mt-1.5 text-[13px] leading-[1.7] text-muted-foreground">
          {compactText(profile.summary, t("worldSummaryEmpty"), 240)}
        </p>
        <div className="mt-3 border-t border-border/40 pt-3">
          <p className="text-[11px] font-medium tracking-[0.16em] text-muted-foreground">{t("worldCoreConflictLabel")}</p>
          <p className="mt-1 text-[13px] leading-[1.7] text-foreground">
            {compactText(profile.coreConflict, t("worldConflictEmpty"), 200)}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setProfileOpen((open) => !open)}
          className="mt-3 flex items-center gap-1 text-[12.5px] font-medium text-primary active:text-primary/70"
        >
          <Pencil className="h-3.5 w-3.5" aria-hidden />
          {profileOpen ? t("worldCollapseEditor") : t("worldEditProfile")}
        </button>

        {profileOpen ? (
          <div className="mt-4 space-y-3">
            <MobileField label={t("worldIdentityLabel")}>
              <input
                value={profile.identity}
                onChange={(event) =>
                  updateStructure((prev) => ({ ...prev, profile: { ...prev.profile, identity: event.target.value } }))
                }
                placeholder={t("worldIdentityPlaceholder")}
                className={MOBILE_INPUT_CLASS}
              />
            </MobileField>
            <MobileField label={t("worldToneLabel")}>
              <input
                value={profile.tone}
                onChange={(event) =>
                  updateStructure((prev) => ({ ...prev, profile: { ...prev.profile, tone: event.target.value } }))
                }
                placeholder={t("worldTonePlaceholder")}
                className={MOBILE_INPUT_CLASS}
              />
            </MobileField>
            <MobileField label={t("worldThemesLabel")} hint={t("worldThemesHint")}>
              <input
                value={profile.themes.join("、")}
                onChange={(event) =>
                  updateStructure((prev) => ({
                    ...prev,
                    profile: {
                      ...prev.profile,
                      themes: event.target.value.split(/[、,，]/).map((item) => item.trim()).filter(Boolean),
                    },
                  }))
                }
                placeholder={t("worldThemesPlaceholder")}
                className={MOBILE_INPUT_CLASS}
              />
            </MobileField>
            <MobileField label={t("worldSummaryLabel")}>
              <textarea
                value={profile.summary}
                onChange={(event) =>
                  updateStructure((prev) => ({ ...prev, profile: { ...prev.profile, summary: event.target.value } }))
                }
                rows={4}
                className={MOBILE_TEXTAREA_CLASS}
              />
            </MobileField>
            <MobileField label={t("worldCoreConflictLabel")}>
              <textarea
                value={profile.coreConflict}
                onChange={(event) =>
                  updateStructure((prev) => ({ ...prev, profile: { ...prev.profile, coreConflict: event.target.value } }))
                }
                rows={3}
                className={MOBILE_TEXTAREA_CLASS}
              />
            </MobileField>
          </div>
        ) : null}
      </section>

      <section className="rounded-2xl bg-muted/40 p-4">
        <div className="flex items-center gap-2">
          <WandSparkles className="h-4 w-4 text-primary" aria-hidden />
          <h3 className="text-[14px] font-medium text-foreground">{t("worldAiSection")}</h3>
        </div>
        <p className="mt-1 text-[12.5px] leading-5 text-muted-foreground">{t("worldAiSectionHint")}</p>
        <div className="mt-3">
          <MobileChoiceRow>
            {AI_SECTIONS.map((item) => (
              <MobileChoiceChip
                key={item.key}
                active={activeAiSection === item.key}
                onClick={() => setActiveAiSection(item.key)}
              >
                {t(item.labelKey, { defaultValue: "" })}
              </MobileChoiceChip>
            ))}
          </MobileChoiceRow>
        </div>
        <button
          type="button"
          onClick={() => void runGenerate()}
          disabled={generateMutation.isPending}
          className="mt-3 flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-primary text-[13.5px] font-medium text-primary-foreground transition-opacity active:opacity-85 disabled:opacity-60"
        >
          <Sparkles className="h-4 w-4" aria-hidden />
          {generateMutation.isPending ? t("worldAiGenerating") : t("worldAiGenerate")}
        </button>
      </section>

      <section className="space-y-2">
        <h3 className="px-1 text-[11px] font-medium leading-4 tracking-[0.16em] text-muted-foreground">
          {t("worldHandbookSections")}
        </h3>
        <div className="overflow-hidden rounded-2xl bg-muted/40">
          <div className="divide-y divide-border/40">
            {(Object.keys(sectionLabels) as EditableSection[]).map((key) => {
              const meta = sectionLabels[key];
              const Icon = meta.icon;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setEditingSection(key)}
                  className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors active:bg-background/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-background text-foreground/70">
                    <Icon className="h-4 w-4" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline gap-2">
                      <span className="text-[15px] leading-6 text-foreground">{meta.title}</span>
                      <span className="text-[11.5px] tabular-nums text-muted-foreground">{t("worldItemsCount", { count: meta.count })}</span>
                    </span>
                    <span className="mt-0.5 block truncate text-[12px] leading-5 text-muted-foreground">{meta.preview}</span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/50" aria-hidden />
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {draft ? (
        <MobileSaveBar
          label={t("worldUnsaved")}
          actionLabel={t("worldSaveHandbook")}
          pendingLabel={t("worldSaving")}
          pending={saveMutation.isPending}
          onSave={() => void runSave()}
        />
      ) : null}
    </div>
  );
}

function AddButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-muted/50 text-[13px] font-medium text-foreground transition-colors active:bg-muted"
    >
      <Plus className="h-4 w-4" aria-hidden />
      {label}
    </button>
  );
}
