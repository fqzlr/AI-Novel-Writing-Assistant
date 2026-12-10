import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, Globe2, Plus, Trash2 } from "lucide-react";
import type { WorldStructuredData } from "@ai-novel/shared/types/world";
import { deleteWorld, getWorldList } from "@/api/world";
import { queryKeys } from "@/api/queryKeys";
import { toast } from "@/components/ui/toast";
import { useTranslation } from "@/i18n";
import { MobileEmpty } from "../../components/MobileEmpty";
import { MobileScreen } from "../../components/MobileScreen";
import { MobileSkeleton } from "../../components/MobileSkeleton";

function parseStructure(raw: string | null | undefined): WorldStructuredData | null {
  if (!raw?.trim()) {
    return null;
  }
  try {
    const parsed = JSON.parse(raw) as Partial<WorldStructuredData>;
    return parsed?.profile ? (parsed as WorldStructuredData) : null;
  } catch {
    return null;
  }
}

function plainSummary(world: { description?: string | null; overviewSummary?: string | null }): string {
  const raw = world.description ?? world.overviewSummary ?? "";
  const text = raw.replace(/\s+/g, " ").trim();
  return text.length > 140 ? `${text.slice(0, 140)}...` : text;
}

export function WorldListScreen() {
  const { t } = useTranslation("mobile");
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const worldListQuery = useQuery({
    queryKey: queryKeys.worlds.all,
    queryFn: getWorldList,
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteWorld(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.worlds.all });
      toast.success(t("worldDeleted"));
    },
    onError: () => toast.error(t("worldDeleteFailed")),
  });

  const worlds = useMemo(() => worldListQuery.data?.data ?? [], [worldListQuery.data]);

  const handleDelete = (id: string, name: string) => {
    if (!window.confirm(t("worldDeleteConfirm", { name }))) {
      return;
    }
    setDeletingId(id);
    deleteMutation.mutate(id, { onSettled: () => setDeletingId(null) });
  };

  return (
    <MobileScreen
      eyebrow={t("worldEyebrow")}
      title={t("worldLibraryTitle")}
      description={t("worldLibraryDescription")}
      action={
        <button
          type="button"
          onClick={() => navigate("/worlds/generator")}
          className="flex h-9 items-center gap-1 rounded-full bg-foreground/[0.07] px-3 text-[13px] font-medium text-foreground transition-colors active:bg-foreground/[0.12] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden />
          {t("worldGenerate")}
        </button>
      }
    >
      {worldListQuery.isLoading ? (
        <MobileSkeleton rows={3} />
      ) : worldListQuery.isError ? (
        <MobileEmpty
          icon={<Globe2 aria-hidden />}
          title={t("worldLoadFailed")}
          action={
            <button
              type="button"
              onClick={() => void worldListQuery.refetch()}
              className="h-10 rounded-xl bg-primary px-5 text-[14px] font-medium text-primary-foreground active:opacity-85"
            >
              {t("worldReload")}
            </button>
          }
        />
      ) : worlds.length === 0 ? (
        <MobileEmpty
          icon={<Globe2 aria-hidden />}
          title={t("worldEmptyTitle")}
          description={t("worldEmptyDescription")}
          action={
            <button
              type="button"
              onClick={() => navigate("/worlds/generator")}
              className="h-11 rounded-xl bg-primary px-5 text-[14px] font-medium text-primary-foreground active:opacity-85"
            >
              {t("worldEmptyAction")}
            </button>
          }
        />
      ) : (
        <>
          <p className="px-1 text-[12px] text-muted-foreground">{t("worldCount", { count: worlds.length })}</p>
          <div className="space-y-3">
            {worlds.map((world) => {
              const structure = parseStructure(world.structureJson);
              const summary = structure?.profile?.summary?.trim() || plainSummary(world) || t("worldNoSummary");
              const tone = structure?.profile?.tone?.trim() || world.worldType?.trim();
              const counts = [
                t("worldRulesCount", { count: structure?.rules?.axioms?.length ?? 0 }),
                t("worldForcesCount", {
                  count: (structure?.forces?.length ?? 0) + (structure?.factions?.length ?? 0),
                }),
                t("worldLocationsCount", { count: structure?.locations?.length ?? 0 }),
                t("worldRelationsCount", {
                  count:
                    (structure?.relations?.forceRelations?.length ?? 0) +
                    (structure?.relations?.locationControls?.length ?? 0),
                }),
              ];

              return (
                <article key={world.id} className="rounded-2xl bg-muted/40 p-4">
                  <div className="flex items-start gap-2">
                    <Link to={`/worlds/${world.id}/workspace`} className="min-w-0 flex-1">
                      <h2 className="line-clamp-2 text-[16px] font-semibold leading-6 text-foreground">{world.name}</h2>
                      <p className="mt-1 line-clamp-2 text-[12.5px] leading-[1.65] text-muted-foreground">{summary}</p>
                    </Link>
                    <button
                      type="button"
                      aria-label={t("worldDelete")}
                      disabled={deletingId === world.id}
                      onClick={() => handleDelete(world.id, world.name)}
                      className="-mr-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted-foreground/80 transition-colors active:bg-background/70 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </button>
                  </div>

                  {tone || world.worldType ? (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {world.worldType ? (
                        <span className="rounded-full bg-background/70 px-2 py-0.5 text-[11px] text-muted-foreground">
                          {world.worldType}
                        </span>
                      ) : null}
                      {tone && tone !== world.worldType ? (
                        <span className="rounded-full bg-primary/[0.08] px-2 py-0.5 text-[11px] text-primary">{tone}</span>
                      ) : null}
                    </div>
                  ) : null}

                  <p className="mt-3 text-[11.5px] text-muted-foreground">{counts.join(" · ")}</p>

                  <Link
                    to={`/worlds/${world.id}/workspace`}
                    className="mt-2 flex items-center gap-0.5 text-[12.5px] font-medium text-primary transition-colors active:text-primary/70"
                  >
                    {t("worldOpenHandbook")}
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden />
                  </Link>
                </article>
              );
            })}
          </div>
        </>
      )}
    </MobileScreen>
  );
}
