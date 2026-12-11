import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { BookOpenText, Plus, Search, X } from "lucide-react";
import { getNovelList } from "@/api/novel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getNovelEditHref } from "@/lib/novelRoutes";
import { useTranslation } from "@/i18n";
import { MobileScreen } from "../components/MobileScreen";
import { MobileEmpty } from "../components/MobileEmpty";
import { MobileSkeleton } from "../components/MobileSkeleton";
import { BookCover } from "../components/BookCover";
import { STATUS_TONE_CLASS, presentMobileTaskStatus } from "../mobilePresentation";
import { cn } from "@/lib/utils";

function progressRatio(written: number, target: number): number {
  if (target <= 0) {
    return 0;
  }
  return Math.min(1, Math.max(0, written / target));
}

export function ShelfScreen() {
  const { t } = useTranslation("mobile");
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const query = useQuery({
    queryKey: ["mobileShelf", page, search],
    queryFn: () => getNovelList({ page, limit: 20, search }),
    refetchInterval: 10000,
  });
  const data = query.data?.data;

  return (
    <MobileScreen
      eyebrow={t("eyebrowShelf")}
      title={t("myNovels")}
      description={t("shelfDescription")}
      action={(
        <Button asChild size="sm" className="h-9 rounded-full px-4 text-[13px]">
          <Link to="/novels/create">
            <Plus className="mr-0.5 h-4 w-4" aria-hidden />
            {t("startCreating")}
          </Link>
        </Button>
      )}
      headerExtra={(
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            aria-label={t("searchNovels")}
            placeholder={t("searchNovels")}
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            className="h-10 rounded-xl border-transparent bg-muted/60 pl-9 pr-9 text-[16px] transition-colors placeholder:text-muted-foreground focus-visible:border-input focus-visible:bg-background"
          />
          {searchInput ? (
            <button
              type="button"
              aria-label={t("clearSearch")}
              onClick={() => setSearchInput("")}
              className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground transition-colors active:bg-background/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="h-3.5 w-3.5" aria-hidden />
            </button>
          ) : null}
        </div>
      )}
    >
      {query.isError ? (
        <div role="alert" className="rounded-xl bg-destructive/5 px-4 py-3 text-[13px] text-destructive">
          <p>{t("novelLoadFailed")}</p>
          <Button variant="outline" size="sm" className="mt-2" onClick={() => void query.refetch()}>
            {t("reload")}
          </Button>
        </div>
      ) : null}

      {query.isPending ? <MobileSkeleton rows={3} /> : null}

      {data && data.items.length > 0 ? (
        <div className="divide-y divide-border/50">
          {data.items.map((novel) => {
            const written = novel.bookProgress?.writtenChapters ?? 0;
            const target = novel.bookProgress?.targetChapters ?? novel.estimatedChapterCount ?? novel._count.chapters;
            const planned = novel._count.chapters;
            const ratio = progressRatio(written, target);
            const status = presentMobileTaskStatus(novel.latestAutoDirectorTask);
            return (
              <Link
                key={novel.id}
                to={getNovelEditHref(novel.id)}
                className="-mx-5 flex items-start gap-3.5 px-5 py-4 transition-colors duration-150 active:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
              >
                <BookCover title={novel.title} coverUrl={novel.primaryCover?.url} />
                <div className="min-w-0 flex-1">
                  <h2 className="line-clamp-2 text-[16px] font-medium leading-[1.35] tracking-[-0.01em] text-foreground">
                    {novel.title}
                  </h2>
                  <p className="mt-1 truncate text-[12.5px] leading-5 text-muted-foreground">
                    {t("progressLine", { written, target: Math.max(target, 1), planned })}
                  </p>
                  <div className="mt-2 flex items-center gap-2">
                    <div className="h-[3px] min-w-0 flex-1 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-foreground/55"
                        style={{ width: `${Math.round(ratio * 100)}%` }}
                      />
                    </div>
                    <span className="shrink-0 text-[11px] tabular-nums leading-4 text-muted-foreground">
                      {Math.round(ratio * 100)}%
                    </span>
                  </div>
                  {status ? (
                    <div className="mt-2 flex min-w-0 items-center gap-1.5">
                      <span
                        aria-hidden
                        className={cn("h-1.5 w-1.5 shrink-0 rounded-full", STATUS_TONE_CLASS[status.tone])}
                      />
                      <span className="shrink-0 text-[12px] leading-5 text-foreground/75">{t(status.labelKey, { defaultValue: "" })}</span>
                      {novel.latestAutoDirectorTask?.currentItemLabel ? (
                        <span className="min-w-0 truncate text-[12px] leading-5 text-muted-foreground">
                          · {novel.latestAutoDirectorTask.currentItemLabel}
                        </span>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </Link>
            );
          })}
        </div>
      ) : null}

      {data && data.items.length === 0 ? (
        <MobileEmpty
          icon={<BookOpenText className="h-6 w-6" />}
          title={t("noNovelsHint")}
          description={search ? t("emptySearchHint") : t("emptyShelfDescription")}
          action={search ? (
            <Button variant="outline" size="sm" className="h-9 rounded-full px-4" onClick={() => setSearchInput("")}>
              {t("clearSearch")}
            </Button>
          ) : (
            <Button asChild size="sm" className="h-9 rounded-full px-4 text-[13px]">
              <Link to="/novels/create">
                <Plus className="mr-0.5 h-4 w-4" aria-hidden />
                {t("startCreating")}
              </Link>
            </Button>
          )}
        />
      ) : null}

      {data && data.totalPages > 1 ? (
        <div className="flex items-center justify-between gap-3">
          <Button
            variant="ghost"
            size="sm"
            className="h-9 rounded-full px-3 text-[13px] text-muted-foreground"
            disabled={page <= 1}
            onClick={() => setPage(page - 1)}
          >
            {t("previousPage")}
          </Button>
          <span className="text-[12px] tabular-nums text-muted-foreground">
            {page} / {data.totalPages}
          </span>
          <Button
            variant="ghost"
            size="sm"
            className="h-9 rounded-full px-3 text-[13px] text-muted-foreground"
            disabled={page >= data.totalPages}
            onClick={() => setPage(page + 1)}
          >
            {t("nextPage")}
          </Button>
        </div>
      ) : null}
    </MobileScreen>
  );
}
