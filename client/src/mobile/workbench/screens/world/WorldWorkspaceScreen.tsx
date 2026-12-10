import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Globe2, MoreHorizontal, Trash2 } from "lucide-react";
import type { ParseKeys } from "i18next";
import { deleteWorld, getWorldDetail, getWorldOverview, getWorldStructure, getWorldVisualization } from "@/api/world";
import { queryKeys } from "@/api/queryKeys";
import { toast } from "@/components/ui/toast";
import { useTranslation } from "@/i18n";
import { featureFlags } from "@/config/featureFlags";
import { MobileEmpty } from "../../components/MobileEmpty";
import { MobileSheet } from "../../components/MobileSheet";
import { MobileSkeleton } from "../../components/MobileSkeleton";
import { parseLayerStates } from "@/pages/worlds/components/workspace/worldWorkspaceShared";
import { parseConsistencyReport } from "@/pages/worlds/worldConsistencyUi";
import { MobileChoiceChip, MobileChoiceRow, compactText } from "./worldMobileUi";
import { WorldHandbookView } from "./WorldHandbookView";
import { WorldOverviewView } from "./WorldOverviewView";
import { WorldLayersView } from "./WorldLayersView";
import { WorldDeepeningView } from "./WorldDeepeningView";
import { WorldConsistencyView } from "./WorldConsistencyView";
import { WorldAssetsView } from "./WorldAssetsView";
import { WorldGraphView } from "./WorldGraphView";

type WorldSection = "handbook" | "overview" | "graph" | "layers" | "deepening" | "consistency" | "assets";

const SECTIONS: Array<{ key: WorldSection; labelKey: ParseKeys<"mobile"> }> = [
  { key: "handbook", labelKey: "worldSectionHandbook" },
  { key: "overview", labelKey: "worldSectionOverview" },
  { key: "graph", labelKey: "worldSectionGraph" },
  { key: "layers", labelKey: "worldSectionLayers" },
  { key: "deepening", labelKey: "worldSectionDeepening" },
  { key: "consistency", labelKey: "worldSectionConsistency" },
  { key: "assets", labelKey: "worldSectionAssets" },
];

export function WorldWorkspaceScreen({ worldId }: { worldId: string }) {
  const { t } = useTranslation("mobile");
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [section, setSection] = useState<WorldSection>("handbook");
  const [menuOpen, setMenuOpen] = useState(false);
  const [dirty, setDirty] = useState(false);

  const detailQuery = useQuery({
    queryKey: queryKeys.worlds.detail(worldId),
    queryFn: () => getWorldDetail(worldId),
    enabled: Boolean(worldId),
  });
  const structureQuery = useQuery({
    queryKey: queryKeys.worlds.structure(worldId),
    queryFn: () => getWorldStructure(worldId),
    enabled: Boolean(worldId),
  });
  const overviewQuery = useQuery({
    queryKey: queryKeys.worlds.overview(worldId),
    queryFn: () => getWorldOverview(worldId),
    enabled: Boolean(worldId),
  });
  const visualizationQuery = useQuery({
    queryKey: queryKeys.worlds.visualization(worldId),
    queryFn: () => getWorldVisualization(worldId),
    enabled: Boolean(worldId) && section === "graph",
  });

  const world = detailQuery.data?.data;
  const issues = useMemo(() => world?.consistencyIssues ?? [], [world?.consistencyIssues]);
  const report = useMemo(
    () => parseConsistencyReport(world?.consistencyReport, issues),
    [issues, world?.consistencyReport],
  );
  const layerStates = useMemo(() => parseLayerStates(world?.layerStates), [world?.layerStates]);
  const visibleSections = useMemo(
    () => (featureFlags.worldVisEnabled ? SECTIONS : SECTIONS.filter((item) => item.key !== "graph")),
    [],
  );

  const invalidateWorld = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.worlds.all }),
      queryClient.invalidateQueries({ queryKey: queryKeys.worlds.detail(worldId) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.worlds.structure(worldId) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.worlds.overview(worldId) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.worlds.visualization(worldId) }),
    ]);
  };

  const deleteMutation = useMutation({
    mutationFn: () => deleteWorld(worldId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.worlds.all });
      toast.success(t("worldDeleted"));
      navigate("/worlds", { replace: true });
    },
    onError: () => toast.error(t("worldDeleteFailed")),
  });

  const changeSection = (next: WorldSection) => {
    if (next === section) {
      return;
    }
    if (dirty && !window.confirm(t("worldDiscardDraft"))) {
      return;
    }
    setDirty(false);
    setSection(next);
  };

  const confirmDelete = () => {
    if (!window.confirm(t("worldDeleteConfirm", { name: world?.name ?? "" }))) {
      return;
    }
    setMenuOpen(false);
    deleteMutation.mutate();
  };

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
                {t("worldWorkspaceEyebrow")}
              </p>
              <h1 className="truncate text-[18px] font-semibold leading-6 text-foreground">
                {world?.name ?? t("worldLoadingWorkspace")}
              </h1>
            </div>
            {world?.version ? (
              <span className="shrink-0 rounded-full bg-muted/50 px-2 py-0.5 text-[10.5px] tabular-nums text-muted-foreground">
                v{world.version}
              </span>
            ) : null}
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label={t("worldMore")}
              className="-mr-2 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors active:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <MoreHorizontal className="h-5 w-5" aria-hidden />
            </button>
          </div>
          <nav aria-label={t("worldSectionsLabel")} className="pb-2">
            <MobileChoiceRow>
              {visibleSections.map((item) => (
                <MobileChoiceChip key={item.key} active={section === item.key} onClick={() => changeSection(item.key)}>
                  {t(item.labelKey, { defaultValue: "" })}
                  {dirty && section === item.key ? " ·" : ""}
                </MobileChoiceChip>
              ))}
            </MobileChoiceRow>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[34rem] px-4 pb-10 pt-4">
        {detailQuery.isLoading ? (
          <MobileSkeleton rows={3} />
        ) : detailQuery.isError || !world ? (
          <MobileEmpty
            icon={<Globe2 aria-hidden />}
            title={t("worldLoadFailed")}
            action={
              <button
                type="button"
                onClick={() => void detailQuery.refetch()}
                className="h-10 rounded-xl bg-primary px-5 text-[14px] font-medium text-primary-foreground active:opacity-85"
              >
                {t("worldReload")}
              </button>
            }
          />
        ) : section === "handbook" ? (
          <WorldHandbookView
            worldId={worldId}
            payload={structureQuery.data?.data}
            loading={structureQuery.isLoading}
            invalidate={invalidateWorld}
            onOpenLayers={() => changeSection("layers")}
            onOpenDeepening={() => changeSection("deepening")}
            onDirtyChange={setDirty}
          />
        ) : section === "overview" ? (
          <WorldOverviewView
            summary={overviewQuery.data?.data?.summary}
            sections={overviewQuery.data?.data?.sections ?? []}
            structure={structureQuery.data?.data?.structure}
            onEditHandbook={() => changeSection("handbook")}
            onOpenLayers={() => changeSection("layers")}
          />
        ) : section === "graph" ? (
          <WorldGraphView
            payload={visualizationQuery.data?.data}
            loading={visualizationQuery.isLoading}
          />
        ) : section === "layers" ? (
          <WorldLayersView worldId={worldId} world={world} layerStates={layerStates} invalidate={invalidateWorld} onDirtyChange={setDirty} />
        ) : section === "deepening" ? (
          <WorldDeepeningView worldId={worldId} questions={world.deepeningQA ?? []} invalidate={invalidateWorld} onDirtyChange={setDirty} />
        ) : section === "consistency" ? (
          <WorldConsistencyView worldId={worldId} report={report} issues={issues} invalidate={invalidateWorld} />
        ) : (
          <WorldAssetsView
            worldId={worldId}
            world={world}
            targetField="background"
            invalidate={invalidateWorld}
          />
        )}

        <p className="mt-6 px-1 text-[11px] leading-5 text-muted-foreground">
          {compactText(world?.description, t("worldWorkspaceDescriptionFallback"), 160)}
        </p>
      </main>

      <MobileSheet
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        title={world?.name ?? t("worldMore")}
        description={t("worldMoreDescription")}
        closeLabel={t("worldClose")}
      >
        <button
          type="button"
          onClick={confirmDelete}
          disabled={deleteMutation.isPending}
          className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-[14px] text-destructive transition-colors active:bg-destructive/[0.06] disabled:opacity-50"
        >
          <Trash2 className="h-4 w-4" aria-hidden />
          {deleteMutation.isPending ? t("worldDeleting") : t("worldDeleteWorld")}
        </button>
      </MobileSheet>
    </div>
  );
}
