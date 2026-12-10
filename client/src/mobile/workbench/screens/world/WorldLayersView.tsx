import { useEffect, useMemo, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import type { ParseKeys } from "i18next";
import { ChevronDown, WandSparkles } from "lucide-react";
import type { World } from "@ai-novel/shared/types/world";
import {
  confirmWorldLayer,
  generateAllWorldLayers,
  generateWorldLayer,
  updateWorldLayer,
} from "@/api/world";
import { useLLMStore } from "@/store/llmStore";
import { useSSE } from "@/hooks/useSSE";
import StreamOutput from "@/components/common/StreamOutput";
import { useTranslation } from "@/i18n";
import {
  LAYERS,
  pickLayerFieldText,
  type LayerKey,
  type RefineAttribute,
} from "@/pages/worlds/components/workspace/worldWorkspaceShared";
import {
  MOBILE_TEXTAREA_CLASS,
  MobileChoiceChip,
  MobileChoiceRow,
  MobileField,
  MobileStatusDot,
} from "./worldMobileUi";

interface WorldLayersViewProps {
  worldId: string;
  world?: World;
  layerStates: Record<string, { status: string; updatedAt?: string }>;
  invalidate: () => Promise<void>;
  onDirtyChange?: (dirty: boolean) => void;
}

const LAYER_LABEL_KEYS: Record<LayerKey, ParseKeys<"mobile">> = {
  foundation: "worldLayerFoundation",
  power: "worldLayerPower",
  society: "worldLayerSociety",
  culture: "worldLayerCulture",
  history: "worldLayerHistory",
  conflict: "worldLayerConflict",
};

const STATUS_KEYS: Record<string, ParseKeys<"mobile">> = {
  pending: "worldLayerStatusPending",
  generated: "worldLayerStatusGenerated",
  confirmed: "worldLayerStatusConfirmed",
  stale: "worldLayerStatusStale",
};

const ATTRIBUTE_KEYS: Record<RefineAttribute, ParseKeys<"mobile">> = {
  background: "worldAttrBackground",
  geography: "worldAttrGeography",
  cultures: "worldAttrCultures",
  magicSystem: "worldAttrMagicSystem",
  politics: "worldAttrPolitics",
  races: "worldAttrRaces",
  religions: "worldAttrReligions",
  technology: "worldAttrTechnology",
  history: "worldAttrHistory",
  economy: "worldAttrEconomy",
  conflicts: "worldAttrConflicts",
  description: "worldAttrDescription",
  factions: "worldAttrFactions",
};

const SELECT_CLASS =
  "h-11 w-full appearance-none rounded-xl border border-transparent bg-muted/60 px-3.5 text-[15px] text-foreground outline-none transition-colors focus-visible:border-input focus-visible:bg-background focus-visible:ring-2 focus-visible:ring-ring";

export function WorldLayersView({ worldId, world, layerStates, invalidate, onDirtyChange }: WorldLayersViewProps) {
  const { t } = useTranslation("mobile");
  const llm = useLLMStore();
  const [selectedLayer, setSelectedLayer] = useState<LayerKey>("foundation");
  const [drafts, setDrafts] = useState<Partial<Record<LayerKey, string>>>({});
  const [refineOpen, setRefineOpen] = useState(false);
  const [refineAttribute, setRefineAttribute] = useState<RefineAttribute>("background");
  const [refineMode, setRefineMode] = useState<"replace" | "alternatives">("replace");
  const [refineLevel, setRefineLevel] = useState<"light" | "deep">("light");

  const refineSSE = useSSE({ onDone: invalidate });
  const draftCount = Object.keys(drafts).length;

  useEffect(() => {
    onDirtyChange?.(draftCount > 0);
  }, [draftCount, onDirtyChange]);
  const worldRecord = world as unknown as Record<string, unknown> | undefined;

  const isInitialLayerGeneration = useMemo(
    () => LAYERS.every((layer) => (layerStates[layer.key]?.status ?? "pending") === "pending"),
    [layerStates],
  );

  const hasDraft = Object.prototype.hasOwnProperty.call(drafts, selectedLayer);
  const value = hasDraft
    ? drafts[selectedLayer] ?? ""
    : pickLayerFieldText(selectedLayer, worldRecord);
  const status = layerStates[selectedLayer]?.status ?? "pending";

  const generateLayerMutation = useMutation({
    mutationFn: (layerKey: LayerKey) =>
      generateWorldLayer(worldId, layerKey, { provider: llm.provider, model: llm.model, temperature: 0.7 }),
    onSuccess: async (response, layerKey) => {
      const generated = response.data?.generated ?? {};
      const text = Object.values(generated).find((item) => typeof item === "string" && item.trim()) ?? "";
      if (typeof text === "string" && text.trim()) {
        setDrafts((prev) => ({ ...prev, [layerKey]: text }));
      }
      await invalidate();
    },
  });

  const generateAllMutation = useMutation({
    mutationFn: () => generateAllWorldLayers(worldId, { provider: llm.provider, model: llm.model, temperature: 0.7 }),
    onSuccess: async () => {
      await invalidate();
    },
  });

  const saveMutation = useMutation({
    mutationFn: (payload: { layerKey: LayerKey; content: string }) =>
      updateWorldLayer(worldId, payload.layerKey, payload.content),
    onSuccess: async (_response, payload) => {
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[payload.layerKey];
        return next;
      });
      await invalidate();
    },
  });

  const confirmMutation = useMutation({
    mutationFn: (layerKey: LayerKey) => confirmWorldLayer(worldId, layerKey),
    onSuccess: invalidate,
  });

  const busy = generateAllMutation.isPending || generateLayerMutation.isPending;

  return (
    <div className="space-y-5">
      <section className="rounded-2xl bg-primary/[0.055] p-4">
        <p className="text-[14px] font-medium text-foreground">
          {isInitialLayerGeneration ? t("worldLayersGenerateAll") : t("worldLayersRefreshAll")}
        </p>
        <p className="mt-1 text-[12.5px] leading-[1.65] text-muted-foreground">{t("worldLayersIntro")}</p>
        <button
          type="button"
          onClick={() => generateAllMutation.mutate()}
          disabled={busy}
          className="mt-3 flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-primary text-[13.5px] font-medium text-primary-foreground transition-opacity active:opacity-85 disabled:opacity-60"
        >
          <WandSparkles className="h-4 w-4" aria-hidden />
          {generateAllMutation.isPending
            ? t("worldLayersGeneratingAll")
            : isInitialLayerGeneration
              ? t("worldLayersGenerateAll")
              : t("worldLayersRefreshAll")}
        </button>
      </section>

      <MobileChoiceRow>
        {LAYERS.map((layer) => {
          const layerStatus = layerStates[layer.key]?.status ?? "pending";
          const active = selectedLayer === layer.key;
          return (
            <MobileChoiceChip key={layer.key} active={active} onClick={() => setSelectedLayer(layer.key)}>
              <span className="flex items-center gap-1.5">
                <MobileStatusDot tone={layerStatus === "pending" ? "muted" : layerStatus === "stale" ? "warning" : "primary"} />
                {t(LAYER_LABEL_KEYS[layer.key], { defaultValue: "" })}
                {Object.prototype.hasOwnProperty.call(drafts, layer.key) ? " ·" : ""}
              </span>
            </MobileChoiceChip>
          );
        })}
      </MobileChoiceRow>

      <section className="space-y-3 rounded-2xl bg-muted/40 p-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-[14px] font-medium text-foreground">{t(LAYER_LABEL_KEYS[selectedLayer], { defaultValue: "" })}</p>
            <p className="mt-0.5 text-[11.5px] text-muted-foreground">
              {t(STATUS_KEYS[status] ?? "worldLayerStatusPending", { defaultValue: "" })}
              {hasDraft ? ` · ${t("worldLayerDraft")}` : ""}
            </p>
          </div>
        </div>
        <textarea
          value={value}
          onChange={(event) => setDrafts((prev) => ({ ...prev, [selectedLayer]: event.target.value }))}
          placeholder={t("worldLayerEmptyHint")}
          className={`${MOBILE_TEXTAREA_CLASS} min-h-[220px]`}
        />
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              if (isInitialLayerGeneration) {
                generateAllMutation.mutate();
                return;
              }
              generateLayerMutation.mutate(selectedLayer);
            }}
            disabled={busy}
            className="h-10 rounded-xl bg-primary text-[13px] font-medium text-primary-foreground transition-opacity active:opacity-85 disabled:opacity-60"
          >
            {generateLayerMutation.isPending && generateLayerMutation.variables === selectedLayer
              ? t("worldLayerOrganizing")
              : t("worldLayerOrganize")}
          </button>
          <button
            type="button"
            onClick={() => saveMutation.mutate({ layerKey: selectedLayer, content: value })}
            disabled={saveMutation.isPending || !value.trim()}
            className="h-10 rounded-xl bg-background text-[13px] font-medium text-foreground transition-colors active:bg-muted disabled:opacity-50"
          >
            {saveMutation.isPending ? t("worldSaving") : t("worldLayerSave")}
          </button>
        </div>
        <button
          type="button"
          onClick={() => confirmMutation.mutate(selectedLayer)}
          disabled={confirmMutation.isPending || busy}
          className="h-10 w-full rounded-xl text-[13px] font-medium text-muted-foreground transition-colors active:bg-background/60 disabled:opacity-50"
        >
          {confirmMutation.isPending ? t("worldLayerConfirming") : t("worldLayerConfirm")}
        </button>
      </section>

      <section className="overflow-hidden rounded-2xl bg-muted/40">
        <button
          type="button"
          aria-expanded={refineOpen}
          onClick={() => setRefineOpen((open) => !open)}
          className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left"
        >
          <span className="min-w-0">
            <span className="block text-[13.5px] font-medium text-foreground">{t("worldLayerRefine")}</span>
            <span className="mt-0.5 block text-[11.5px] leading-5 text-muted-foreground">{t("worldLayerRefineHint")}</span>
          </span>
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${refineOpen ? "rotate-180" : ""}`}
            aria-hidden
          />
        </button>
        {refineOpen ? (
          <div className="space-y-3 px-4 pb-4">
            <MobileField label={t("worldLayerRefineAttribute")}>
              <div className="relative">
                <select
                  value={refineAttribute}
                  onChange={(event) => setRefineAttribute(event.target.value as RefineAttribute)}
                  className={SELECT_CLASS}
                >
                  {(Object.keys(ATTRIBUTE_KEYS) as RefineAttribute[]).map((key) => (
                    <option key={key} value={key}>{t(ATTRIBUTE_KEYS[key], { defaultValue: "" })}</option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              </div>
            </MobileField>
            <div className="grid grid-cols-2 gap-2">
              <MobileField label={t("worldLayerRefineMode")}>
                <div className="relative">
                  <select
                    value={refineMode}
                    onChange={(event) => setRefineMode(event.target.value as "replace" | "alternatives")}
                    className={SELECT_CLASS}
                  >
                    <option value="replace">{t("worldLayerRefineReplace")}</option>
                    <option value="alternatives">{t("worldLayerRefineAlternatives")}</option>
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                </div>
              </MobileField>
              <MobileField label={t("worldLayerRefineLevel")}>
                <div className="relative">
                  <select
                    value={refineLevel}
                    onChange={(event) => setRefineLevel(event.target.value as "light" | "deep")}
                    className={SELECT_CLASS}
                  >
                    <option value="light">{t("worldLayerRefineLight")}</option>
                    <option value="deep">{t("worldLayerRefineDeep")}</option>
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                </div>
              </MobileField>
            </div>
            <button
              type="button"
              onClick={() =>
                void refineSSE.start(`/worlds/${worldId}/refine`, {
                  attribute: refineAttribute,
                  currentValue: (world?.[refineAttribute] ?? "") || "N/A",
                  refinementLevel: refineLevel,
                  mode: refineMode,
                  alternativesCount: 3,
                  provider: llm.provider,
                  model: llm.model,
                })
              }
              disabled={refineSSE.isStreaming}
              className="h-10 w-full rounded-xl bg-background text-[13px] font-medium text-foreground transition-colors active:bg-muted disabled:opacity-60"
            >
              {refineSSE.isStreaming ? t("worldLayerRefining") : t("worldLayerRefineStart")}
            </button>
            {refineSSE.content || refineSSE.isStreaming ? (
              <StreamOutput content={refineSSE.content} isStreaming={refineSSE.isStreaming} onAbort={refineSSE.abort} />
            ) : null}
          </div>
        ) : null}
      </section>
    </div>
  );
}
