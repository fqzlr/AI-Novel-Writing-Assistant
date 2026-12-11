import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ChevronLeft, ChevronRight, ListOrdered, PenLine, Type } from "lucide-react";
import { getNovelDetail, updateNovelChapter } from "@/api/novel";
import { useChapterDraft } from "@/pages/novels/components/chapterEditor/document";
import { Button } from "@/components/ui/button";
import { useTranslation } from "@/i18n";
import { cn } from "@/lib/utils";
import { MobileSheet } from "../components/MobileSheet";
import { countWords } from "../mobilePresentation";

const READER_SCALE_KEY = "mobile.reader.scale";
const READER_SCALES = [16.5, 18, 19.5] as const;

function readStoredScale(): number {
  if (typeof window === "undefined") {
    return 1;
  }
  try {
    const stored = Number(window.localStorage.getItem(READER_SCALE_KEY));
    return stored === 0 || stored === 1 || stored === 2 ? stored : 1;
  } catch {
    return 1;
  }
}

function toParagraphs(content: string): string[] {
  return content
    .split(/\r?\n+/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
}

export function ChapterScreen({ novelId, chapterId }: { novelId: string; chapterId: string }) {
  const { t } = useTranslation("mobile");
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [scale, setScale] = useState(readStoredScale);
  const [fontPanelOpen, setFontPanelOpen] = useState(false);
  const [chaptersOpen, setChaptersOpen] = useState(false);
  const [progress, setProgress] = useState(0);

  const query = useQuery({
    queryKey: ["mobileNovel", novelId],
    queryFn: () => getNovelDetail(novelId),
    refetchInterval: 15000,
  });
  const novel = query.data?.data;
  const chapters = useMemo(
    () => [...(novel?.chapters ?? [])].sort((left, right) => left.order - right.order),
    [novel?.chapters],
  );
  const chapterIndex = chapters.findIndex((item) => item.id === chapterId);
  const chapter = chapterIndex >= 0 ? chapters[chapterIndex] : undefined;
  const previousChapter = chapterIndex > 0 ? chapters[chapterIndex - 1] : null;
  const nextChapter = chapterIndex >= 0 && chapterIndex < chapters.length - 1 ? chapters[chapterIndex + 1] : null;
  const draft = useChapterDraft({ novelId, chapter, busy: saving });

  const paragraphs = useMemo(() => toParagraphs(chapter?.content ?? ""), [chapter?.content]);
  const readingSize = READER_SCALES[scale];

  useEffect(() => {
    window.scrollTo(0, 0);
    setEditing(false);
    setError("");
    setChaptersOpen(false);
    setFontPanelOpen(false);
  }, [chapterId]);

  useEffect(() => {
    if (editing) {
      return;
    }
    const updateProgress = () => {
      const scrollable = document.documentElement.scrollHeight - window.innerHeight;
      setProgress(scrollable <= 0 ? 0 : Math.min(1, Math.max(0, window.scrollY / scrollable)));
    };
    updateProgress();
    window.addEventListener("scroll", updateProgress, { passive: true });
    return () => window.removeEventListener("scroll", updateProgress);
  }, [editing, chapterId, paragraphs.length]);

  const backToBook = () => navigate(`/novels/${encodeURIComponent(novelId)}/edit`);

  const changeScale = (next: number) => {
    setScale(next);
    try {
      window.localStorage.setItem(READER_SCALE_KEY, String(next));
    } catch {
      // Reader size is a convenience preference; ignore blocked storage.
    }
  };

  const openChapter = (id: string) => {
    setChaptersOpen(false);
    navigate(`/novels/${encodeURIComponent(novelId)}/chapters/${encodeURIComponent(id)}`);
  };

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

  const headerTitle = chapter
    ? t("chapterOrderWithTitle", { order: chapter.order, title: chapter.title })
    : t("untitledNovel");
  const headerMeta = editing
    ? t("characterCount", { length: countWords(draft.contentDraft) })
    : chapter
      ? t("characterCount", { length: countWords(chapter.content) })
      : "";

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      {!editing ? (
        <div aria-hidden="true" className="fixed inset-x-0 top-0 z-50 h-[2px] bg-transparent">
          <div
            className="h-full bg-foreground/35 transition-[width] duration-150 ease-out"
            style={{ width: `${progress * 100}%` }}
          />
        </div>
      ) : null}

      <header className="sticky top-0 z-30 bg-background/90 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
        <div className="mx-auto flex w-full max-w-[34rem] items-center gap-1 px-2 py-1">
          <button
            type="button"
            onClick={backToBook}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-foreground transition-colors duration-150 active:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label={t("backToBook")}
          >
            <ArrowLeft className="h-[18px] w-[18px]" aria-hidden />
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[14.5px] font-medium leading-5 text-foreground">{headerTitle}</h1>
            <p className="truncate text-[11px] leading-4 text-muted-foreground">{headerMeta}</p>
          </div>
          {chapter ? (
            <button
              type="button"
              onClick={() => setChaptersOpen(true)}
              aria-label={t("tableOfContents")}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors duration-150 active:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ListOrdered className="h-[18px] w-[18px]" aria-hidden />
            </button>
          ) : null}
        </div>
      </header>

      <main className="mx-auto w-full max-w-[34rem] flex-1 px-5 pt-5">
        {query.isPending && !novel ? (
          <div className="space-y-3" role="status">
            {Array.from({ length: 8 }).map((_, index) => (
              <div key={index} className="h-4 animate-pulse rounded-full bg-muted/60" style={{ width: `${88 - (index % 3) * 8}%` }} />
            ))}
          </div>
        ) : null}

        {query.isError ? (
          <div role="alert" className="rounded-xl bg-destructive/5 px-4 py-3 text-[13px] text-destructive">
            <p>{t("novelLoadFailed")}</p>
            <Button variant="outline" size="sm" className="mt-2" onClick={() => void query.refetch()}>
              {t("reload")}
            </Button>
          </div>
        ) : null}

        {query.isSuccess && !chapter ? (
          <p role="alert" className="rounded-xl bg-destructive/5 px-4 py-3 text-[13px] text-destructive">
            {t("chapterNotFound")}
          </p>
        ) : null}

        {chapter ? (
          <>
            {draft.restored || draft.isDirty ? (
              <p role="status" className="mb-4 rounded-xl bg-muted/60 px-3.5 py-2.5 text-[12.5px] leading-5 text-muted-foreground">
                {t("unsavedLocalDraftNotice")}
              </p>
            ) : null}
            {draft.storageError ? (
              <p role="alert" className="mb-4 text-[12.5px] text-destructive">{t("localDraftSaveFailed")}</p>
            ) : null}
            {draft.hasExternalChange ? (
              <div role="alert" className="mb-4 space-y-2 rounded-xl bg-warning/10 px-3.5 py-3 text-[12.5px] leading-5 text-warning">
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
                className="min-h-[58dvh] w-full resize-none rounded-2xl bg-muted/40 px-4 py-4 text-[17px] leading-[1.9] text-foreground outline-none transition-colors focus-visible:bg-background focus-visible:ring-2 focus-visible:ring-ring"
                value={draft.contentDraft}
                disabled={saving}
                onChange={(event) => draft.setContentDraft(event.target.value)}
              />
            ) : paragraphs.length > 0 ? (
              <>
                <article
                  className="mobile-reading text-foreground/90"
                  style={{ fontSize: `${readingSize}px`, lineHeight: 1.92 }}
                >
                  {paragraphs.map((paragraph, index) => (
                    <p key={`${chapter.id}-${index}`}>{paragraph}</p>
                  ))}
                </article>

                <div className="mt-12 border-t border-border/60 pt-6">
                  <p className="text-center text-[11px] tracking-[0.18em] text-muted-foreground">
                    {t("endOfChapter")}
                  </p>
                  <div className="mt-4 flex items-stretch gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      className="h-11 flex-1 rounded-xl text-[14px]"
                      disabled={!previousChapter}
                      onClick={() => previousChapter && openChapter(previousChapter.id)}
                    >
                      <ChevronLeft className="mr-1 h-4 w-4" aria-hidden />
                      {t("previousChapter")}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      className="h-11 flex-1 rounded-xl text-[14px]"
                      disabled={!nextChapter}
                      onClick={() => nextChapter && openChapter(nextChapter.id)}
                    >
                      {t("nextChapter")}
                      <ChevronRight className="ml-1 h-4 w-4" aria-hidden />
                    </Button>
                  </div>
                  <Button type="button" variant="ghost" className="mt-2 h-10 w-full rounded-xl text-[13px] text-muted-foreground" onClick={backToBook}>
                    {t("backToBook")}
                  </Button>
                </div>
              </>
            ) : (
              <p className="rounded-2xl bg-muted/45 px-4 py-8 text-center text-[13.5px] leading-6 text-muted-foreground">
                {t("readAfterAiSaves")}
              </p>
            )}
          </>
        ) : null}
      </main>

      {chapter ? (
        <div className="sticky bottom-0 z-40 mt-4 border-t border-border/60 bg-background/95 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-xl">
          {fontPanelOpen && !editing ? (
            <div className="mx-auto flex w-full max-w-[34rem] items-center justify-between gap-3 px-5 py-2">
              <span className="text-[12px] text-muted-foreground">{t("fontSize")}</span>
              <div className="flex items-center gap-1.5">
                {READER_SCALES.map((_, index) => (
                  <button
                    key={index}
                    type="button"
                    aria-pressed={scale === index}
                    aria-label={t(`fontScale${index + 1}` as "fontScale1" | "fontScale2" | "fontScale3")}
                    onClick={() => changeScale(index)}
                    className={cn(
                      "flex h-8 min-w-[42px] items-center justify-center rounded-full border px-2 text-[13px] transition-colors",
                      scale === index
                        ? "border-foreground/15 bg-foreground/[0.07] text-foreground"
                        : "border-transparent text-muted-foreground active:bg-muted",
                    )}
                  >
                    {t(`fontScale${index + 1}` as "fontScale1" | "fontScale2" | "fontScale3")}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <div className="mx-auto flex w-full max-w-[34rem] items-center gap-1.5 px-3 py-2">
            {editing ? (
              <>
                <Button
                  type="button"
                  className="h-11 flex-1 rounded-xl text-[15px]"
                  disabled={saving || !draft.isDirty || draft.hasExternalChange}
                  onClick={() => void save()}
                >
                  {saving ? t("savingEllipsis") : t("saveManuscript")}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  className="h-11 rounded-xl px-4 text-[13px] text-muted-foreground"
                  disabled={saving}
                  onClick={() => setEditing(false)}
                >
                  {t("backToReading")}
                </Button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setChaptersOpen(true)}
                  className="flex h-11 w-[62px] flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] text-muted-foreground transition-colors active:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <ListOrdered className="h-[17px] w-[17px]" aria-hidden />
                  {t("tableOfContents")}
                </button>
                <button
                  type="button"
                  aria-expanded={fontPanelOpen}
                  onClick={() => setFontPanelOpen((previous) => !previous)}
                  className={cn(
                    "flex h-11 w-[62px] flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    fontPanelOpen ? "bg-muted text-foreground" : "text-muted-foreground active:bg-muted",
                  )}
                >
                  <Type className="h-[17px] w-[17px]" aria-hidden />
                  {t("fontSize")}
                </button>
                <Button
                  type="button"
                  className="h-11 flex-1 rounded-xl text-[15px]"
                  onClick={() => {
                    setFontPanelOpen(false);
                    setEditing(true);
                  }}
                >
                  <PenLine className="mr-1.5 h-4 w-4" aria-hidden />
                  {t("editManuscript")}
                </Button>
              </>
            )}
          </div>
          {error ? <p role="alert" className="px-5 pb-2 text-[12.5px] text-destructive">{error}</p> : null}
        </div>
      ) : null}

      <MobileSheet
        open={chaptersOpen}
        onClose={() => setChaptersOpen(false)}
        title={t("tableOfContents")}
        description={t("chapterListDescription", { count: chapters.length })}
        closeLabel={t("closeSheet")}
      >
        <div className="pb-2">
          {chapters.length === 0 ? (
            <p className="px-3 py-6 text-center text-[13px] text-muted-foreground">{t("noChapters")}</p>
          ) : (
            chapters.map((item) => {
              const isCurrent = item.id === chapterId;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => openChapter(item.id)}
                  aria-current={isCurrent ? "true" : undefined}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors duration-150",
                    isCurrent ? "bg-muted" : "active:bg-muted/60",
                  )}
                >
                  <span className="w-7 shrink-0 text-[12px] tabular-nums text-muted-foreground">{item.order}</span>
                  <span className="min-w-0 flex-1 truncate text-[14.5px] text-foreground">{item.title}</span>
                  <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">
                    {t("characterCount", { length: countWords(item.content) })}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </MobileSheet>
    </div>
  );
}
