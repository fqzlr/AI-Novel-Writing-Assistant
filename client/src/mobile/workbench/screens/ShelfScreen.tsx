import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Plus } from "lucide-react";
import { getNovelList } from "@/api/novel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MobileScreen } from "../components/MobileScreen";
import { useTranslation } from "@/i18n";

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
      title={t("myNovels")}
      description={t("shelfDescription")}
      action={(
        <Button asChild size="sm">
          <Link to="/novels/create">
            <Plus className="mr-1 h-4 w-4" aria-hidden />
            {t("startCreating")}
          </Link>
        </Button>
      )}
    >
      <Input
        aria-label={t("searchNovels")}
        placeholder={t("searchNovels")}
        value={searchInput}
        onChange={(event) => setSearchInput(event.target.value)}
        className="h-11 text-base"
      />

      {query.isError ? (
        <div role="alert" className="text-sm text-destructive">
          <p>{t("novelLoadFailed")}</p>
          <Button variant="outline" size="sm" onClick={() => void query.refetch()}>
            {t("reload")}
          </Button>
        </div>
      ) : null}

      {query.isPending ? <p role="status" className="text-sm text-muted-foreground">{t("loadingNovel")}</p> : null}

      <div className="divide-y divide-border/60">
        {data?.items.map((novel) => {
          const written = novel.bookProgress?.writtenChapters ?? 0;
          const target = novel.bookProgress?.targetChapters ?? novel.estimatedChapterCount ?? novel._count.chapters;
          const planned = novel._count.chapters;
          const ratio = progressRatio(written, target);
          return (
            <Link
              key={novel.id}
              to={`/novels/${encodeURIComponent(novel.id)}/edit`}
              className="block py-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="min-w-0 truncate text-base font-medium text-foreground">{novel.title}</h2>
                <span className="shrink-0 text-sm text-muted-foreground">
                  {t("chapterProgress", { done: written, total: Math.max(target, 1) })}
                </span>
              </div>
              <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-foreground/70" style={{ width: `${ratio * 100}%` }} />
              </div>
              <p className="mt-2 text-sm text-muted-foreground">
                {t("progressLine", { written, target: Math.max(target, 1), planned })}
              </p>
              {novel.latestAutoDirectorTask?.currentItemLabel ? (
                <p className="mt-1 truncate text-sm text-foreground/80">{novel.latestAutoDirectorTask.currentItemLabel}</p>
              ) : null}
            </Link>
          );
        })}
      </div>

      {data && data.total === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">{t("noNovelsHint")}</p>
      ) : null}

      {data && data.totalPages > 1 ? (
        <div className="flex items-center justify-between gap-3">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            {t("previousPage")}
          </Button>
          <span className="text-sm text-muted-foreground">{page} / {data.totalPages}</span>
          <Button variant="outline" size="sm" disabled={page >= data.totalPages} onClick={() => setPage(page + 1)}>
            {t("nextPage")}
          </Button>
        </div>
      ) : null}
    </MobileScreen>
  );
}
