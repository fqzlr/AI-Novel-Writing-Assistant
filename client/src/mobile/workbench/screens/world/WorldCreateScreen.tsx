import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Check, ChevronDown, Loader2, Minus, Plus } from "lucide-react";
import type {
  WorldGenerationBlueprint,
  WorldOptionRefinementLevel,
  WorldReferenceContext,
  WorldReferenceMode,
  WorldSkeletonGenerationCounts,
  WorldSkeletonGenerationPayload,
  WorldSkeletonPreset,
} from "@ai-novel/shared/types/worldWizard";
import {
  WORLD_SKELETON_COUNT_LIMITS,
  WORLD_SKELETON_PRESET_COUNTS,
  serializeWorldGenerationBlueprint,
} from "@ai-novel/shared/types/worldWizard";
import {
  createWorld,
  generateWorldSkeleton,
  WORLD_INSPIRATION_ANALYZE_STREAM_PATH,
  type WorldInspirationAnalysisResult,
} from "@/api/world";
import { queryKeys } from "@/api/queryKeys";
import { featureFlags } from "@/config/featureFlags";
import { useSSE } from "@/hooks/useSSE";
import { useLLMStore } from "@/store/llmStore";
import { toast } from "@/components/ui/toast";
import { useTranslation } from "@/i18n";
import type { ParseKeys } from "i18next";
import {
  buildDefaultPropertySelectionState,
  buildDefaultReferenceSeedSelection,
  clampOptionsCount,
  DEFAULT_DIMENSIONS,
  REFERENCE_MODE_OPTIONS,
  type InspirationMode,
  type WorldGeneratorConceptCard,
} from "@/pages/worlds/components/generator/worldGeneratorShared";
import { useWorldGeneratorDerivedState } from "@/pages/worlds/components/generator/useWorldGeneratorDerivedState";
import { createEmptyWorldReferenceSeedBundle } from "@ai-novel/shared/types/worldWizard";
import {
  MOBILE_INPUT_CLASS,
  MOBILE_TEXTAREA_CLASS,
  MobileChoiceChip,
  MobileChoiceRow,
  MobileField,
  MobileBlock,
} from "./worldMobileUi";
import { WorldSkeletonPreview } from "./WorldSkeletonPreview";

type Step = 1 | 2 | 3;

const STEP_KEYS: Array<{ step: Step; labelKey: ParseKeys<"mobile"> }> = [
  { step: 1, labelKey: "worldCreateStepIdea" },
  { step: 2, labelKey: "worldCreateStepScale" },
  { step: 3, labelKey: "worldCreateStepPreview" },
];

const MODE_KEYS: Array<{ value: InspirationMode; labelKey: ParseKeys<"mobile">; descKey: ParseKeys<"mobile"> }> = [
  { value: "free", labelKey: "worldCreateModeFree", descKey: "worldCreateModeFreeDesc" },
  { value: "reference", labelKey: "worldCreateModeReference", descKey: "worldCreateModeReferenceDesc" },
  { value: "random", labelKey: "worldCreateModeRandom", descKey: "worldCreateModeRandomDesc" },
];

const PRESET_KEYS: Array<{ value: WorldSkeletonPreset; labelKey: ParseKeys<"mobile">; descKey: ParseKeys<"mobile"> }> = [
  { value: "light", labelKey: "worldCreatePresetLight", descKey: "worldCreatePresetLightDesc" },
  { value: "standard", labelKey: "worldCreatePresetStandard", descKey: "worldCreatePresetStandardDesc" },
  { value: "epic", labelKey: "worldCreatePresetEpic", descKey: "worldCreatePresetEpicDesc" },
];

const COUNT_KEYS: Array<{ key: keyof WorldSkeletonGenerationCounts; labelKey: ParseKeys<"mobile"> }> = [
  { key: "rules", labelKey: "worldCountRules" },
  { key: "factionGroups", labelKey: "worldCountFactionGroups" },
  { key: "forces", labelKey: "worldCountForces" },
  { key: "locations", labelKey: "worldCountLocations" },
  { key: "conflicts", labelKey: "worldCountConflicts" },
  { key: "storyEntrySuggestions", labelKey: "worldCountStoryEntry" },
];

const REFINEMENT_KEYS: Array<{ value: WorldOptionRefinementLevel; labelKey: ParseKeys<"mobile"> }> = [
  { value: "basic", labelKey: "worldCreateRefinementBasic" },
  { value: "standard", labelKey: "worldCreateRefinementStandard" },
  { value: "detailed", labelKey: "worldCreateRefinementDetailed" },
];

function CountStepper({
  value,
  min,
  max,
  label,
  decreaseLabel,
  increaseLabel,
  onChange,
}: {
  value: number;
  min: number;
  max: number;
  label: string;
  decreaseLabel: string;
  increaseLabel: string;
  onChange: (value: number) => void;
}) {
  const clamp = (next: number) => Math.min(max, Math.max(min, next));
  return (
    <div className="flex items-center justify-between gap-3 py-2.5">
      <span className="min-w-0 flex-1 text-[13.5px] text-foreground">{label}</span>
      <div className="flex shrink-0 items-center gap-1 rounded-xl bg-background px-1 py-0.5 shadow-[inset_0_0_0_1px] shadow-foreground/10">
        <button
          type="button"
          aria-label={`${decreaseLabel} ${label}`}
          disabled={value <= min}
          onClick={() => onChange(clamp(value - 1))}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-foreground/70 transition-colors active:bg-background disabled:opacity-30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Minus className="h-3.5 w-3.5" aria-hidden />
        </button>
        <span className="w-6 text-center text-[14px] tabular-nums text-foreground">{value}</span>
        <button
          type="button"
          aria-label={`${increaseLabel} ${label}`}
          disabled={value >= max}
          onClick={() => onChange(clamp(value + 1))}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-foreground/70 transition-colors active:bg-background disabled:opacity-30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden />
        </button>
      </div>
    </div>
  );
}

function SelectShell({ children }: { children: ReactNode }) {
  return (
    <div className="relative">
      {children}
      <ChevronDown
        className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden
      />
    </div>
  );
}

export function WorldCreateScreen() {
  const { t } = useTranslation("mobile");
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const llm = useLLMStore();

  const [step, setStep] = useState<Step>(1);
  const [worldName, setWorldName] = useState("");
  const [selectedGenreId, setSelectedGenreId] = useState("");
  const [inspirationMode, setInspirationMode] = useState<InspirationMode>("free");
  const [inspirationText, setInspirationText] = useState("");
  const [selectedKnowledgeDocumentIds] = useState<string[]>([]);
  const [referenceMode, setReferenceMode] = useState<WorldReferenceMode>("adapt_world");
  const [preserveText, setPreserveText] = useState("");
  const [allowedChangesText, setAllowedChangesText] = useState("");
  const [forbiddenText, setForbiddenText] = useState("");
  const [optionRefinementLevel, setOptionRefinementLevel] = useState<WorldOptionRefinementLevel>("standard");
  const [optionsCount, setOptionsCount] = useState(6);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [concept, setConcept] = useState<WorldGeneratorConceptCard | null>(null);
  const [propertyOptions, setPropertyOptions] = useState<NonNullable<WorldInspirationAnalysisResult["propertyOptions"]>>([]);
  const [referenceAnchors, setReferenceAnchors] = useState<NonNullable<WorldInspirationAnalysisResult["referenceAnchors"]>>([]);
  const [referenceSeeds, setReferenceSeeds] = useState(createEmptyWorldReferenceSeedBundle());
  const [skeletonPreset, setSkeletonPreset] = useState<WorldSkeletonPreset>("standard");
  const [skeletonCounts, setSkeletonCounts] = useState<WorldSkeletonGenerationCounts>(
    WORLD_SKELETON_PRESET_COUNTS.standard,
  );
  const [skeleton, setSkeleton] = useState<WorldSkeletonGenerationPayload | null>(null);


  const {
    genreTreeQuery,
    genreOptions,
    selectedGenre,
    isReferenceMode,
    effectiveKnowledgeDocumentIds,
    preserveElements,
    allowedChanges,
    forbiddenElements,
    matchedTemplateWorldType,
    worldTypeAnalysisHint,
    selectedTemplate,
  } = useWorldGeneratorDerivedState({
    selectedGenreId,
    inspirationMode,
    selectedKnowledgeDocumentIds,
    preserveText,
    allowedChangesText,
    forbiddenText,
    selectedTemplateKey: "custom",
    propertyOptions,
  });

  const resetGeneratedState = () => {
    setConcept(null);
    setPropertyOptions([]);
    setReferenceAnchors([]);
    setReferenceSeeds(createEmptyWorldReferenceSeedBundle());
    setSkeleton(null);
  };

  const analyzeStream = useSSE({
    onDone: async (fullContent) => {
      try {
        const response = JSON.parse(fullContent) as WorldInspirationAnalysisResult;
        const nextConcept = response?.conceptCard;
        if (!nextConcept) {
          throw new Error(t("worldCreateAnalyzeFailed"));
        }
        setConcept(nextConcept);
        setPropertyOptions(response.propertyOptions ?? []);
        setReferenceAnchors(response.referenceAnchors ?? []);
        setReferenceSeeds(response.referenceSeeds ?? createEmptyWorldReferenceSeedBundle());
        setSkeleton(null);
        setStep(2);
      } catch {
        toast.error(t("worldCreateAnalyzeFailed"));
      }
    },
  });

  useEffect(() => {
    if (analyzeStream.error) {
      toast.error(analyzeStream.error);
    }
  }, [analyzeStream.error]);

  const canAnalyze =
    !analyzeStream.isStreaming
    && Boolean(selectedGenre)
    && (
      inspirationMode === "random"
      || (isReferenceMode
        ? Boolean(inspirationText.trim() || effectiveKnowledgeDocumentIds.length > 0)
        : Boolean(inspirationText.trim()))
    );

  const handleAnalyze = () => {
    resetGeneratedState();
    void analyzeStream.start(WORLD_INSPIRATION_ANALYZE_STREAM_PATH, {
      input: inspirationText,
      mode: inspirationMode,
      worldType: worldTypeAnalysisHint || undefined,
      knowledgeDocumentIds: effectiveKnowledgeDocumentIds,
      referenceMode: isReferenceMode ? referenceMode : undefined,
      preserveElements: isReferenceMode ? preserveElements : undefined,
      allowedChanges: isReferenceMode ? allowedChanges : undefined,
      forbiddenElements: isReferenceMode ? forbiddenElements : undefined,
      refinementLevel: optionRefinementLevel,
      optionsCount,
      provider: llm.provider,
      model: llm.model,
    });
  };

  const buildReferenceContext = (): WorldReferenceContext | null =>
    isReferenceMode
      ? {
        mode: referenceMode,
        preserveElements,
        allowedChanges,
        forbiddenElements,
        anchors: referenceAnchors,
        referenceSeeds,
        selectedSeedIds: buildDefaultReferenceSeedSelection(referenceSeeds),
      }
      : null;

  const buildBlueprint = (): WorldGenerationBlueprint => {
    const defaultSelection = buildDefaultPropertySelectionState(propertyOptions);
    return {
      version: 1,
      classicElements: [],
      propertySelections: propertyOptions.map((option) => {
        const selectedChoice = option.choices?.find(
          (choice) => choice.id === defaultSelection.selectedChoiceIds[option.id],
        );
        return {
          optionId: option.id,
          name: option.name,
          description: option.description,
          targetLayer: option.targetLayer,
          detail: null,
          choiceId: selectedChoice?.id ?? null,
          choiceLabel: selectedChoice?.label ?? null,
          choiceSummary: selectedChoice?.summary ?? null,
          source: option.source,
          libraryItemId: option.libraryItemId ?? null,
          sourceCategory: option.sourceCategory ?? null,
        };
      }),
      referenceContext: buildReferenceContext(),
    };
  };

  const generateMutation = useMutation({
    mutationFn: async () => {
      const response = await generateWorldSkeleton({
        idea: [
          inspirationText.trim(),
          concept?.summary ? `${t("worldCreateConceptCard")}：${concept.summary}` : "",
        ].filter(Boolean).join("\n\n") || t("worldCreateIdeaFallback"),
        worldType:
          selectedGenre?.path
          || concept?.worldType
          || matchedTemplateWorldType
          || selectedTemplate?.worldType
          || t("worldCustomType"),
        template: selectedTemplate?.name ?? "自定义",
        referenceContext: buildReferenceContext(),
        blueprint: buildBlueprint(),
        options: { preset: skeletonPreset, counts: skeletonCounts },
        provider: llm.provider,
        model: llm.model,
      });
      return response.data;
    },
    onSuccess: (payload) => {
      setSkeleton(payload ?? null);
      setStep(3);
    },
    onError: () => toast.error(t("worldSkeletonFailed")),
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!skeleton) {
        throw new Error(t("worldSkeletonFailed"));
      }
      return createWorld({
        name: worldName.trim() || skeleton.concept.name || t("worldUntitledName"),
        description: skeleton.structuredData.profile.summary || skeleton.concept.oneSentence,
        worldType:
          selectedGenre?.path
          || concept?.worldType
          || matchedTemplateWorldType
          || selectedTemplate?.worldType
          || t("worldCustomType"),
        templateKey: selectedTemplate?.key ?? "custom",
        selectedDimensions: JSON.stringify(DEFAULT_DIMENSIONS),
        selectedElements: serializeWorldGenerationBlueprint(buildBlueprint()),
        knowledgeDocumentIds: effectiveKnowledgeDocumentIds,
        structure: skeleton.structuredData,
        bindingSupport: skeleton.bindingSupport,
      });
    },
    onSuccess: async (response) => {
      const createdId = response.data?.id;
      await queryClient.invalidateQueries({ queryKey: queryKeys.worlds.all });
      if (createdId) {
        toast.success(t("worldCreated"));
        navigate(`/worlds/${createdId}/workspace`, { replace: true });
      } else {
        navigate("/worlds", { replace: true });
      }
    },
    onError: () => toast.error(t("worldSaveFailed")),
  });

  const changePreset = (preset: WorldSkeletonPreset) => {
    setSkeletonPreset(preset);
    setSkeletonCounts(WORLD_SKELETON_PRESET_COUNTS[preset]);
    setSkeleton(null);
  };

  const ideaPlaceholder = useMemo(() => {
    if (isReferenceMode) {
      return t("worldCreateIdeaPlaceholderRef");
    }
    return inspirationMode === "random"
      ? t("worldCreateIdeaPlaceholderRandom")
      : t("worldCreateIdeaPlaceholderFree");
  }, [inspirationMode, isReferenceMode, t]);

  const analyzeLabel = analyzeStream.isStreaming
    ? t("worldCreateAnalyzing")
    : isReferenceMode
      ? t("worldCreateAnalyzeReference")
      : t("worldCreateAnalyze");

  const canGenerate = Boolean(concept) && !generateMutation.isPending;

  // The wizard flag mirrors the desktop route guard: without it, fall back to the library.
  if (!featureFlags.worldWizardEnabled) {
    return <Navigate to="/worlds" replace />;
  }

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <header className="sticky top-0 z-30 bg-background/95 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
        <div className="mx-auto w-full max-w-[34rem] px-4">
          <div className="flex items-center gap-1 py-1.5">
            <button
              type="button"
              onClick={() => navigate("/worlds")}
              aria-label={t("backToWorldLibrary")}
              className="-ml-2 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-foreground transition-colors active:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ArrowLeft className="h-[18px] w-[18px]" aria-hidden />
            </button>
            <div className="min-w-0 flex-1">
              <p className="text-[10.5px] font-medium leading-4 tracking-[0.16em] text-muted-foreground">
                {t("worldCreateEyebrow")}
              </p>
              <h1 className="truncate text-[18px] font-semibold leading-6 text-foreground">
                {t(STEP_KEYS[step - 1].labelKey, { defaultValue: "" })}
              </h1>
            </div>
          </div>
          <nav aria-label={t("worldCreateStepsLabel")} className="pb-2">
            <MobileChoiceRow>
              {STEP_KEYS.map((item) => {
                const done = item.step < step;
                return (
                  <MobileChoiceChip
                    key={item.step}
                    active={step === item.step}
                    onClick={() => {
                      if (item.step === step) {
                        return;
                      }
                      // Forward jumps only make sense once the previous step produced data.
                      if (item.step === 2 && !concept) {
                        toast.error(t("worldCreateNeedConcept"));
                        return;
                      }
                      if (item.step === 3 && !skeleton) {
                        toast.error(t("worldCreateNeedSkeleton"));
                        return;
                      }
                      setStep(item.step);
                    }}
                  >
                    {done ? <Check className="mr-1 inline h-3 w-3" aria-hidden /> : null}
                    {t(item.labelKey, { defaultValue: "" })}
                  </MobileChoiceChip>
                );
              })}
            </MobileChoiceRow>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[34rem] px-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))] pt-4">
        <div key={step} className="mobile-screen-in space-y-6">
          {step === 1 ? (
            <>
              <MobileBlock label={t("worldCreateBasicsLabel")} description={t("worldCreateIdeaDescription")}>
                <div className="space-y-4">
                  <MobileField label={t("worldCreateNameLabel")} hint={t("worldCreateNameHint")}>
                    <input
                      value={worldName}
                      onChange={(event) => setWorldName(event.target.value)}
                      placeholder={t("worldCreateNamePlaceholder")}
                      className={MOBILE_INPUT_CLASS}
                    />
                  </MobileField>

                  {genreTreeQuery.isLoading ? (
                    <MobileField label={t("worldCreateGenreLabel")}>
                      <div className="flex h-11 items-center rounded-xl bg-background/70 px-3.5 text-[15px] text-muted-foreground">
                        {t("worldCreateGenreLoading")}
                      </div>
                    </MobileField>
                  ) : genreOptions.length === 0 ? (
                    <div>
                      <p className="mb-1.5 text-[12.5px] font-medium text-muted-foreground">
                        {t("worldCreateGenreLabel")}
                      </p>
                      <div className="rounded-xl bg-background/70 p-3.5">
                        <p className="text-[12.5px] leading-5 text-muted-foreground">{t("worldCreateGenreEmpty")}</p>
                        <button
                          type="button"
                          onClick={() => navigate("/genres")}
                          className="mt-2 h-9 rounded-lg bg-foreground/[0.07] px-3.5 text-[13px] font-medium text-foreground active:bg-foreground/[0.12]"
                        >
                          {t("worldCreateGenreManage")}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <MobileField label={t("worldCreateGenreLabel")}>
                      <SelectShell>
                        <select
                          value={selectedGenreId}
                          onChange={(event) => {
                            setSelectedGenreId(event.target.value);
                            resetGeneratedState();
                          }}
                          className={`${MOBILE_INPUT_CLASS} appearance-none pr-10`}
                        >
                          <option value="">{t("worldCreateGenrePlaceholder")}</option>
                          {genreOptions.map((genre) => (
                            <option key={genre.id} value={genre.id}>
                              {genre.path}
                            </option>
                          ))}
                        </select>
                      </SelectShell>
                    </MobileField>
                  )}

                  {selectedGenre ? (
                    <div className="rounded-xl bg-background/70 px-3.5 py-3">
                      <p className="text-[12.5px] leading-5 text-muted-foreground">
                        {selectedGenre.description?.trim() || selectedGenre.path}
                      </p>
                    </div>
                  ) : null}
                </div>
              </MobileBlock>

              <MobileBlock label={t("worldCreateModeLabel")}>
                <div className="space-y-2">
                  {MODE_KEYS.map((item) => {
                    const active = inspirationMode === item.value;
                    return (
                      <button
                        key={item.value}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          setInspirationMode(item.value);
                          resetGeneratedState();
                        }}
                        className={`w-full rounded-xl px-3.5 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                          active ? "bg-background shadow-[inset_0_0_0_1px] shadow-foreground/25" : "bg-background/55 active:bg-background/80"
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <span className={`h-1.5 w-1.5 rounded-full ${active ? "bg-primary" : "bg-muted-foreground/35"}`} aria-hidden />
                          <span className="text-[14px] font-medium text-foreground">{t(item.labelKey, { defaultValue: "" })}</span>
                        </span>
                        <span className="mt-1 block pl-3.5 text-[12px] leading-[1.6] text-muted-foreground">
                          {t(item.descKey, { defaultValue: "" })}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </MobileBlock>

              {isReferenceMode ? (
                <MobileBlock label={t("worldCreateReferenceModeLabel")}>
                  <div className="space-y-3">
                    <SelectShell>
                      <select
                        value={referenceMode}
                        onChange={(event) => {
                          setReferenceMode(event.target.value as WorldReferenceMode);
                          setSkeleton(null);
                        }}
                        className={`${MOBILE_INPUT_CLASS} appearance-none pr-10`}
                      >
                        {REFERENCE_MODE_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </SelectShell>
                    <p className="text-[12px] leading-[1.6] text-muted-foreground">
                      {REFERENCE_MODE_OPTIONS.find((item) => item.value === referenceMode)?.description}
                    </p>

                    {referenceAnchors.length > 0 ? (
                      <ul className="space-y-1.5 rounded-xl bg-background/70 px-3.5 py-3">
                        {referenceAnchors.slice(0, 4).map((anchor) => (
                          <li key={anchor.id} className="text-[12px] leading-[1.6] text-muted-foreground">
                            <span className="font-medium text-foreground">{anchor.label}</span>
                            {" · "}
                            {anchor.content}
                          </li>
                        ))}
                      </ul>
                    ) : null}

                    <MobileField label={t("worldCreateReferencePreserveLabel")}>
                      <textarea
                        value={preserveText}
                        onChange={(event) => setPreserveText(event.target.value)}
                        placeholder={t("worldCreateReferencePreservePlaceholder")}
                        rows={3}
                        className={MOBILE_TEXTAREA_CLASS}
                      />
                    </MobileField>
                    <MobileField label={t("worldCreateReferenceAllowLabel")}>
                      <textarea
                        value={allowedChangesText}
                        onChange={(event) => setAllowedChangesText(event.target.value)}
                        placeholder={t("worldCreateReferenceAllowPlaceholder")}
                        rows={3}
                        className={MOBILE_TEXTAREA_CLASS}
                      />
                    </MobileField>
                    <MobileField label={t("worldCreateReferenceForbidLabel")}>
                      <textarea
                        value={forbiddenText}
                        onChange={(event) => setForbiddenText(event.target.value)}
                        placeholder={t("worldCreateReferenceForbidPlaceholder")}
                        rows={3}
                        className={MOBILE_TEXTAREA_CLASS}
                      />
                    </MobileField>
                  </div>
                </MobileBlock>
              ) : null}

              <MobileBlock label={t("worldCreateIdeaTextLabel")}>
                <textarea
                  value={inspirationText}
                  onChange={(event) => setInspirationText(event.target.value)}
                  placeholder={ideaPlaceholder}
                  rows={6}
                  className={MOBILE_TEXTAREA_CLASS}
                />
              </MobileBlock>

              <section className="space-y-2">
                <button
                  type="button"
                  onClick={() => setAdvancedOpen((value) => !value)}
                  className="flex w-full items-center justify-between gap-3 px-1 py-1 text-left"
                >
                  <span className="min-w-0">
                    <span className="block text-[11px] font-medium tracking-[0.16em] text-muted-foreground">
                      {t("worldCreateAdvanced")}
                    </span>
                    <span className="mt-0.5 block text-[12px] leading-5 text-muted-foreground/85">
                      {t("worldCreateAdvancedHint")}
                    </span>
                  </span>
                  <span className="shrink-0 text-[12.5px] font-medium text-primary">
                    {advancedOpen ? t("worldCollapseEditor") : t("worldCreateAdvancedOpen")}
                  </span>
                </button>
                {advancedOpen ? (
                  <div className="mobile-sheet-in space-y-4 rounded-2xl bg-muted/40 p-4">
                    <div>
                      <p className="mb-1.5 text-[12.5px] font-medium text-muted-foreground">
                        {t("worldCreateRefinementLabel")}
                      </p>
                      <MobileChoiceRow>
                        {REFINEMENT_KEYS.map((item) => (
                          <MobileChoiceChip
                            key={item.value}
                            active={optionRefinementLevel === item.value}
                            onClick={() => setOptionRefinementLevel(item.value)}
                          >
                            {t(item.labelKey, { defaultValue: "" })}
                          </MobileChoiceChip>
                        ))}
                      </MobileChoiceRow>
                    </div>
                    <div>
                      <p className="mb-1.5 text-[12.5px] font-medium text-muted-foreground">
                        {t("worldCreateOptionsCountLabel")}
                      </p>
                      <div className="flex items-center justify-between gap-3 rounded-xl bg-background/70 px-3.5 py-2">
                        <span className="text-[13.5px] text-foreground">
                          {t("worldCreateOptionsCountValue", { count: optionsCount })}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            aria-label={t("worldCreateDecrease")}
                            onClick={() => setOptionsCount((value) => clampOptionsCount(value - 1))}
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-foreground/70 active:bg-background"
                          >
                            <Minus className="h-3.5 w-3.5" aria-hidden />
                          </button>
                          <button
                            type="button"
                            aria-label={t("worldCreateIncrease")}
                            onClick={() => setOptionsCount((value) => clampOptionsCount(value + 1))}
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-foreground/70 active:bg-background"
                          >
                            <Plus className="h-3.5 w-3.5" aria-hidden />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : null}
              </section>

              {concept ? (
                <MobileBlock label={isReferenceMode ? t("worldCreateReferenceSummary") : t("worldCreateConceptCard")}>
                  <div className="space-y-2">
                    <div className="flex flex-wrap gap-1.5">
                      <span className="rounded-full bg-background/80 px-2 py-0.5 text-[11px] text-muted-foreground">
                        {concept.worldType}
                      </span>
                      <span className="rounded-full bg-primary/[0.09] px-2 py-0.5 text-[11px] text-primary">
                        {concept.tone}
                      </span>
                      {concept.keywords.slice(0, 3).map((keyword) => (
                        <span key={keyword} className="rounded-full bg-background/80 px-2 py-0.5 text-[11px] text-muted-foreground">
                          {keyword}
                        </span>
                      ))}
                    </div>
                    <p className="text-[13px] leading-[1.75] text-foreground/85">{concept.summary}</p>
                  </div>
                </MobileBlock>
              ) : null}

              {analyzeStream.isStreaming ? (
                <div className="flex items-start gap-2.5 rounded-2xl bg-muted/40 px-4 py-3">
                  <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-primary" aria-hidden />
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium text-foreground">{t("worldCreateAnalyzing")}</p>
                    <p className="mt-0.5 text-[12px] leading-[1.6] text-muted-foreground">
                      {analyzeStream.latestRun?.message
                        || (isReferenceMode
                          ? t("worldCreateAnalyzingReferenceHint")
                          : t("worldCreateAnalyzingHint"))}
                    </p>
                  </div>
                </div>
              ) : null}
            </>
          ) : null}

          {step === 2 ? (
            <>
              <MobileBlock label={t("worldCreateScaleTitle")} description={t("worldCreateScaleDescription")}>
                <div className="space-y-2">
                  {PRESET_KEYS.map((item) => {
                    const active = skeletonPreset === item.value;
                    const preset = WORLD_SKELETON_PRESET_COUNTS[item.value];
                    return (
                      <button
                        key={item.value}
                        type="button"
                        aria-pressed={active}
                        onClick={() => changePreset(item.value)}
                        className={`w-full rounded-xl px-3.5 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                          active ? "bg-background shadow-[inset_0_0_0_1px] shadow-foreground/25" : "bg-background/55 active:bg-background/80"
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <span className={`h-1.5 w-1.5 rounded-full ${active ? "bg-primary" : "bg-muted-foreground/35"}`} aria-hidden />
                          <span className="text-[14px] font-medium text-foreground">{t(item.labelKey, { defaultValue: "" })}</span>
                        </span>
                        <span className="mt-1 block pl-3.5 text-[12px] leading-[1.6] text-muted-foreground">
                          {t(item.descKey, { defaultValue: "" })}
                        </span>
                        <span className="mt-1.5 block pl-3.5 text-[11.5px] tabular-nums text-muted-foreground/80">
                          {t("worldCreatePresetCounts", {
                            forces: preset.forces,
                            locations: preset.locations,
                            conflicts: preset.conflicts,
                          })}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </MobileBlock>

              <MobileBlock label={t("worldCreateCountsTitle")} description={t("worldCreateCountsDescription")}>
                <div className="divide-y divide-border/50">
                  {COUNT_KEYS.map((item) => (
                    <CountStepper
                      key={item.key}
                      label={t(item.labelKey, { defaultValue: "" })}
                      value={skeletonCounts[item.key]}
                      min={WORLD_SKELETON_COUNT_LIMITS[item.key].min}
                      max={WORLD_SKELETON_COUNT_LIMITS[item.key].max}
                      decreaseLabel={t("worldCreateDecrease")}
                      increaseLabel={t("worldCreateIncrease")}
                      onChange={(value) => {
                        setSkeletonCounts((prev) => ({ ...prev, [item.key]: value }));
                        setSkeleton(null);
                      }}
                    />
                  ))}
                </div>
              </MobileBlock>
            </>
          ) : null}

          {step === 3 && skeleton ? (
            <WorldSkeletonPreview skeleton={skeleton} />
          ) : null}
        </div>
      </main>

      <div className="sticky bottom-0 z-30 border-t border-border/60 bg-background/95 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2.5 backdrop-blur-xl">
        <div className="mx-auto w-full max-w-[34rem] px-4">
          {step === 1 ? (
            <button
              type="button"
              onClick={handleAnalyze}
              disabled={!canAnalyze}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary text-[15px] font-medium text-primary-foreground transition-opacity active:opacity-85 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {analyzeStream.isStreaming ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
              {analyzeLabel}
            </button>
          ) : step === 2 ? (
            <button
              type="button"
              onClick={() => generateMutation.mutate()}
              disabled={!canGenerate}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary text-[15px] font-medium text-primary-foreground transition-opacity active:opacity-85 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {generateMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
              {generateMutation.isPending ? t("worldGeneratingSkeleton") : t("worldGenerateSkeleton")}
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="h-11 shrink-0 rounded-xl bg-muted/60 px-4 text-[14px] font-medium text-foreground active:bg-muted"
              >
                {t("worldPreviewBack")}
              </button>
              <button
                type="button"
                onClick={() => saveMutation.mutate()}
                disabled={saveMutation.isPending}
                className="flex h-11 min-w-0 flex-1 items-center justify-center gap-2 rounded-xl bg-primary text-[15px] font-medium text-primary-foreground transition-opacity active:opacity-85 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {saveMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
                {saveMutation.isPending ? t("worldPreviewSaving") : t("worldPreviewSave")}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
