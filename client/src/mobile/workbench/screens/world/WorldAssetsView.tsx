import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import type { ParseKeys } from "i18next";
import { Camera, Download, LibraryBig, Search, Upload } from "lucide-react";
import type { World } from "@ai-novel/shared/types/world";
import {
  createWorldSnapshot,
  exportWorldData,
  importWorldData,
  listWorldLibrary,
  listWorldSnapshots,
  restoreWorldSnapshot,
  useWorldLibraryItem,
} from "@/api/world";
import { queryKeys } from "@/api/queryKeys";
import { toast } from "@/components/ui/toast";
import { formatDateTime, useTranslation } from "@/i18n";
import type { LayerField } from "@/pages/worlds/components/workspace/worldWorkspaceShared";
import {
  MOBILE_INPUT_CLASS,
  MOBILE_TEXTAREA_CLASS,
  MobileBlock,
  MobileChoiceChip,
  MobileChoiceRow,
} from "./worldMobileUi";

interface WorldAssetsViewProps {
  worldId: string;
  world?: World;
  targetField: LayerField;
  invalidate: () => Promise<void>;
}

const IMPORT_FORMATS: Array<{ key: "text" | "markdown" | "json"; labelKey: ParseKeys<"mobile"> }> = [
  { key: "text", labelKey: "worldFormatText" },
  { key: "markdown", labelKey: "worldFormatMarkdown" },
  { key: "json", labelKey: "worldFormatJson" },
];

export function WorldAssetsView({ worldId, world, targetField, invalidate }: WorldAssetsViewProps) {
  const { t } = useTranslation("mobile");
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [snapshotLabel, setSnapshotLabel] = useState("");
  const [keyword, setKeyword] = useState("");
  const [importFormat, setImportFormat] = useState<"text" | "markdown" | "json">("text");
  const [importContent, setImportContent] = useState("");
  const [restoringId, setRestoringId] = useState<string | null>(null);

  const snapshotsQuery = useQuery({
    queryKey: queryKeys.worlds.snapshots(worldId),
    queryFn: () => listWorldSnapshots(worldId),
  });
  const libraryQuery = useQuery({
    queryKey: queryKeys.worlds.library(`mobile-${world?.worldType ?? "all"}-${keyword.trim()}`),
    queryFn: () =>
      listWorldLibrary({
        worldType: world?.worldType ?? undefined,
        keyword: keyword.trim() || undefined,
        limit: 20,
      }),
  });

  const createSnapshotMutation = useMutation({
    mutationFn: () => createWorldSnapshot(worldId, snapshotLabel.trim() || undefined),
    onSuccess: async () => {
      setSnapshotLabel("");
      await queryClient.invalidateQueries({ queryKey: queryKeys.worlds.snapshots(worldId) });
    },
  });

  const restoreMutation = useMutation({
    mutationFn: (snapshotId: string) => restoreWorldSnapshot(worldId, snapshotId),
    onSuccess: async () => {
      await invalidate();
      toast.success(t("worldSnapshotRestored"));
    },
    onError: () => toast.error(t("worldSnapshotRestoreFailed")),
  });

  const exportMutation = useMutation({
    mutationFn: (format: "markdown" | "json") => exportWorldData(worldId, format),
    onSuccess: async (response) => {
      const content = response.data?.content;
      if (!content) {
        toast.error(t("worldExportFailed"));
        return;
      }
      try {
        await navigator.clipboard.writeText(content);
        toast.success(t("worldExportDone"));
      } catch {
        toast.error(t("worldExportFailed"));
      }
    },
    onError: () => toast.error(t("worldExportFailed")),
  });

  const importMutation = useMutation({
    mutationFn: () =>
      importWorldData({
        format: importFormat,
        content: importContent,
        name: world?.name,
      }),
    onSuccess: async (response) => {
      setImportContent("");
      await queryClient.invalidateQueries({ queryKey: queryKeys.worlds.all });
      const created = response.data;
      if (created?.id) {
        toast.success(t("worldImportDone"));
        navigate(`/worlds/${created.id}/workspace`, { replace: true });
      }
    },
    onError: () => toast.error(t("worldImportFailed")),
  });

  const applyMutation = useMutation({
    mutationFn: (libraryId: string) => useWorldLibraryItem(libraryId, { worldId, targetField }),
    onSuccess: async () => {
      await invalidate();
      toast.success(t("worldLibraryApplied"));
    },
    onError: () => toast.error(t("worldLibraryApplyFailed")),
  });

  const restore = (snapshotId: string, label: string) => {
    if (!window.confirm(t("worldSnapshotRestoreConfirm", { label }))) {
      return;
    }
    setRestoringId(snapshotId);
    restoreMutation.mutate(snapshotId, { onSettled: () => setRestoringId(null) });
  };

  const snapshots = snapshotsQuery.data?.data ?? [];
  const libraryItems = libraryQuery.data?.data ?? [];

  return (
    <div className="space-y-6">
      <MobileBlock label={t("worldAssetsSnapshots")} description={t("worldAssetsSnapshotsDesc")}>
        <div className="space-y-2">
          <input
            value={snapshotLabel}
            onChange={(event) => setSnapshotLabel(event.target.value)}
            placeholder={t("worldSnapshotLabel")}
            className={MOBILE_INPUT_CLASS}
          />
          <button
            type="button"
            onClick={() => createSnapshotMutation.mutate()}
            disabled={createSnapshotMutation.isPending}
            className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-primary text-[13px] font-medium text-primary-foreground transition-opacity active:opacity-85 disabled:opacity-60"
          >
            <Camera className="h-4 w-4" aria-hidden />
            {createSnapshotMutation.isPending ? t("worldSnapshotCreating") : t("worldSnapshotCreate")}
          </button>
        </div>

        <div className="mt-3 space-y-2">
          {snapshotsQuery.isLoading ? (
            <p className="text-[12px] text-muted-foreground">{t("worldSnapshotLoading")}</p>
          ) : snapshots.length === 0 ? (
            <p className="text-[12px] leading-5 text-muted-foreground">{t("worldSnapshotEmpty")}</p>
          ) : (
            snapshots.map((snapshot) => {
              const label = snapshot.label?.trim() || formatDateTime(snapshot.createdAt);
              return (
                <div key={snapshot.id} className="flex items-center gap-3 rounded-xl bg-background/60 px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] text-foreground">{label}</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">{formatDateTime(snapshot.createdAt)}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => restore(snapshot.id, label)}
                    disabled={restoringId === snapshot.id}
                    className="h-8 shrink-0 rounded-full bg-muted/70 px-3.5 text-[12px] font-medium text-foreground transition-colors active:bg-muted disabled:opacity-50"
                  >
                    {restoringId === snapshot.id ? t("worldSnapshotRestoring") : t("worldSnapshotRestore")}
                  </button>
                </div>
              );
            })
          )}
        </div>
      </MobileBlock>

      <MobileBlock label={t("worldAssetsLibrary")} description={t("worldAssetsLibraryDesc")}>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            placeholder={t("worldLibrarySearch")}
            className={`${MOBILE_INPUT_CLASS} pl-10`}
          />
        </div>
        <div className="mt-3 space-y-2">
          {libraryQuery.isLoading ? (
            <p className="text-[12px] text-muted-foreground">{t("worldLibraryLoading")}</p>
          ) : libraryItems.length === 0 ? (
            <p className="text-[12px] leading-5 text-muted-foreground">{t("worldLibraryEmpty")}</p>
          ) : (
            libraryItems.map((item) => (
              <div key={item.id} className="rounded-xl bg-background/60 px-3 py-2.5">
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] text-foreground">{item.name}</p>
                    {item.description ? (
                      <p className="mt-0.5 line-clamp-2 text-[11.5px] leading-5 text-muted-foreground">{item.description}</p>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    onClick={() => applyMutation.mutate(item.id)}
                    disabled={applyMutation.isPending}
                    className="h-8 shrink-0 rounded-full bg-muted/70 px-3 text-[12px] font-medium text-foreground transition-colors active:bg-muted disabled:opacity-50"
                  >
                    {t("worldLibraryApply")}
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </MobileBlock>

      <MobileBlock label={t("worldAssetsTransfer")} description={t("worldTransferHint")}>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => exportMutation.mutate("markdown")}
            disabled={exportMutation.isPending}
            className="flex h-10 items-center justify-center gap-1.5 rounded-xl bg-background/70 text-[12.5px] font-medium text-foreground transition-colors active:bg-muted disabled:opacity-60"
          >
            <Download className="h-4 w-4" aria-hidden />
            {t("worldExportMarkdown")}
          </button>
          <button
            type="button"
            onClick={() => exportMutation.mutate("json")}
            disabled={exportMutation.isPending}
            className="flex h-10 items-center justify-center gap-1.5 rounded-xl bg-background/70 text-[12.5px] font-medium text-foreground transition-colors active:bg-muted disabled:opacity-60"
          >
            <Download className="h-4 w-4" aria-hidden />
            {t("worldExportJson")}
          </button>
        </div>

        <div className="mt-4 border-t border-border/40 pt-4">
          <p className="mb-2 text-[11.5px] text-muted-foreground">{t("worldImportFormat")}</p>
          <MobileChoiceRow>
            {IMPORT_FORMATS.map((format) => (
              <MobileChoiceChip
                key={format.key}
                active={importFormat === format.key}
                onClick={() => setImportFormat(format.key)}
              >
                {t(format.labelKey, { defaultValue: "" })}
              </MobileChoiceChip>
            ))}
          </MobileChoiceRow>
          <textarea
            value={importContent}
            onChange={(event) => setImportContent(event.target.value)}
            rows={5}
            placeholder={t("worldImportPlaceholder")}
            className={`${MOBILE_TEXTAREA_CLASS} mt-3`}
          />
          <button
            type="button"
            onClick={() => importMutation.mutate()}
            disabled={importMutation.isPending || !importContent.trim()}
            className="mt-2 flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-primary text-[13px] font-medium text-primary-foreground transition-opacity active:opacity-85 disabled:opacity-50"
          >
            <Upload className="h-4 w-4" aria-hidden />
            {importMutation.isPending ? t("worldImporting") : t("worldImport")}
          </button>
        </div>
      </MobileBlock>

      <p className="flex items-start gap-2 px-1 text-[11.5px] leading-5 text-muted-foreground">
        <LibraryBig className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
        {t("worldAssetsFooter")}
      </p>
    </div>
  );
}
