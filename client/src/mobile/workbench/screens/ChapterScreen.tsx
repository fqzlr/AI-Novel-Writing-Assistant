import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, PenLine } from "lucide-react";
import { getNovelDetail, updateNovelChapter } from "@/api/novel";
import { useChapterDraft } from "@/pages/novels/components/chapterEditor/document";
import { Button } from "@/components/ui/button";
import { useTranslation } from "@/i18n";
import { cn } from "@/lib/utils";

export function ChapterScreen({ novelId, chapterId }: { novelId: string; chapterId: string }) {
  const { t } = useTranslation("mobile");
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const query = useQuery({
    queryKey: ["mobileNovel", novelId],
    queryFn: () => getNovelDetail(novelId),
    refetchInterval: 15000,
  });
  const novel = query.data?.data;
  const chapter = novel?.chapters.find((item) => item.id === chapterId);
  const draft = useChapterDraft({ novelId, chapter, busy: saving });

  const backToBook = () => navigate(`/novels/${encodeURIComponent(novelId)}/edit`);

  async function save() {
    if (!chapter) {
      return;
    }
    setSaving(true);
    setError("");
    const content = draft.contentDraft;
    try {
      const response = await updateNovelChapter(novelId, chapter.id, {
        content,
        expectedUpdatedAt: draft.savedUpdatedAt,
        expectedContent: draft.savedContent,
      });
      if (!response.data) {
        throw new Error(t("saveManuscriptFailed"));
      }
      draft.acknowledgeSave(content, response.data);
      await queryClient.invalidateQueries({ queryKey: ["mobileNovel", novelId] });
      setEditing(false);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("saveManuscriptFailed"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <header className="sticky top-0 z-30 border-b border-border/60 bg-background/95 backdrop-blur">
        <div className="mx-auto flex w-full max-w-xl items-center gap-2 px-2 py-1">
          <button
            type="button"
            onClick={backToBook}
            className="flex min-h-11 min-w-11 items-center justify-center rounded-md text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label={t("backToBook")}
          >
            <ArrowLeft className="h-5 w-5" aria-hidden />
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-base font-medium">
              {chapter ? t("chapterOrderWithTitle", { order: chapter.order, title: chapter.title }) : t("untitledNovel")}
            </h1>
            <p className="text-xs text-muted-foreground">
              {chapter?.content?.trim()
                ? t("characterCount", { length: chapter.content.length })
                : t("manuscriptPendingGeneration")}
            </p>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-xl flex-1 px-4 pb-28 pt-4">
        {query.isPending ? <p role="status" className="text-sm text-muted-foreground">{t("loadingNovel")}</p> : null}
        {query.isError ? (
          <div role="alert" className="space-y-2 text-sm text-destructive">
            <p>{t("novelLoadFailed")}</p>
            <Button variant="outline" size="sm" onClick={() => void query.refetch()}>{t("reload")}</Button>
          </div>
        ) : null}
        {query.isSuccess && !chapter ? <p role="alert" className="text-sm text-destructive">{t("chapterNotFound")}</p> : null}

        {chapter ? (
          <>
            {draft.restored || draft.isDirty ? (
              <p role="status" className="mb-3 text-sm text-muted-foreground">{t("unsavedLocalDraftNotice")}</p>
            ) : null}
            {draft.storageError ? <p role="alert" className="mb-3 text-sm text-destructive">{t("localDraftSaveFailed")}</p> : null}
            {draft.hasExternalChange ? (
              <div role="alert" className="mb-3 space-y-2 text-sm text-destructive">
                <p>{t("savedManuscriptChanged")}</p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    if (window.confirm(t("loadSavedManuscriptConfirm"))) {
                      draft.loadSavedVersion();
                    }
                  }}
                >
                  {t("loadSavedManuscript")}
                </Button>
              </div>
            ) : null}

            {editing ? (
              <textarea
                aria-label={t("chapterManuscript")}
                className="min-h-[62dvh] w-full resize-none rounded-md border border-input bg-background px-3 py-3 text-base leading-8 text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                value={draft.contentDraft}
                disabled={saving}
                onChange={(event) => draft.setContentDraft(event.target.value)}
              />
            ) : (
              <article className="whitespace-pre-wrap break-words text-base leading-8 text-foreground">
                {chapter.content || t("readAfterAiSaves")}
              </article>
            )}
          </>
        ) : null}
      </main>

      {chapter ? (
        <div
          className={cn(
            "fixed inset-x-0 bottom-0 z-40 border-t border-border/60 bg-background/95 backdrop-blur",
            "pb-[max(0.75rem,env(safe-area-inset-bottom))]",
          )}
        >
          <div className="mx-auto flex w-full max-w-xl items-center gap-2 px-4 py-2">
            {editing ? (
              <>
                <Button
                  type="button"
                  className="h-11 flex-1 text-base"
                  disabled={saving || !draft.isDirty || draft.hasExternalChange}
                  onClick={() => void save()}
                >
                  {saving ? t("savingEllipsis") : t("saveManuscript")}
                </Button>
                <Button type="button" variant="ghost" className="h-11" disabled={saving} onClick={() => setEditing(false)}>
                  {t("backToReading")}
                </Button>
              </>
            ) : (
              <Button type="button" variant="outline" className="h-11 flex-1 text-base" onClick={() => setEditing(true)}>
                <PenLine className="mr-2 h-4 w-4" aria-hidden />
                {t("editManuscript")}
              </Button>
            )}
          </div>
          {error ? <p role="alert" className="px-4 pb-2 text-sm text-destructive">{error}</p> : null}
        </div>
      ) : null}
    </div>
  );
}
