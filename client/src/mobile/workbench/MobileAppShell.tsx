import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { useLocation, useNavigate, Outlet } from "react-router-dom";
import { useTranslation } from "@/i18n";
import { cn } from "@/lib/utils";
import AppRouteFallback from "@/components/layout/AppRouteFallback";
import { MobileTabBar } from "./MobileTabBar";
import { resolveMobileRoute } from "./mobileRoutes";
import { ShelfScreen } from "./screens/ShelfScreen";
import { RecordsScreen } from "./screens/RecordsScreen";
import { ToolsScreen } from "./screens/ToolsScreen";
import { AccountScreen } from "./screens/AccountScreen";
import { CreateNovelScreen } from "./screens/CreateNovelScreen";
import { ChapterScreen } from "./screens/ChapterScreen";

const TAB_BAR_PADDING = "pb-[calc(4.75rem+env(safe-area-inset-bottom))]";

export function MobileAppShell() {
  const location = useLocation();
  const navigate = useNavigate();
  const { t } = useTranslation("mobile");
  const route = resolveMobileRoute(location.pathname);

  if (route.kind === "chapter") {
    return <ChapterScreen novelId={route.novelId} chapterId={route.chapterId} />;
  }

  if (route.kind === "novel") {
    return (
      <div className="min-h-dvh bg-background text-foreground">
        <div className="mx-auto flex w-full max-w-xl items-center gap-1 px-2 py-1">
          <button
            type="button"
            onClick={() => navigate("/novels")}
            className="flex min-h-11 items-center gap-1 rounded-md px-2 text-sm text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label={t("backToShelf")}
          >
            <ArrowLeft className="h-4 w-4" aria-hidden />
            {t("tabShelf")}
          </button>
        </div>
        <Suspense fallback={<AppRouteFallback />}>
          <Outlet />
        </Suspense>
      </div>
    );
  }

  const embededHasTabBar = route.kind === "embedded" && Boolean(route.tab);
  const showTabBar = route.kind === "shell" || route.kind === "create" || embededHasTabBar;
  const showBackBar = route.kind === "create" || route.kind === "embedded";

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      {showBackBar ? (
        <div className="sticky top-0 z-30 border-b border-border/60 bg-background/95 backdrop-blur">
          <div className="mx-auto flex w-full max-w-xl items-center gap-2 px-2 py-1">
            <button
              type="button"
              onClick={() => (location.key === "default" ? navigate("/novels") : navigate(-1))}
              className="flex min-h-11 min-w-11 items-center justify-center rounded-md text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label={t("goBack")}
            >
              <ArrowLeft className="h-5 w-5" aria-hidden />
            </button>
            <span className="truncate text-sm text-muted-foreground">{t("workbenchTitle")}</span>
          </div>
        </div>
      ) : null}

      <main className={cn("min-w-0 flex-1", showTabBar && TAB_BAR_PADDING)}>
        {route.kind === "shell" ? (
          route.screen === "shelf" ? (
            <ShelfScreen />
          ) : route.screen === "records" ? (
            <RecordsScreen />
          ) : route.screen === "tools" ? (
            <ToolsScreen />
          ) : (
            <AccountScreen />
          )
        ) : route.kind === "create" ? (
          <CreateNovelScreen />
        ) : (
          <Suspense fallback={<AppRouteFallback />}>
            <Outlet />
          </Suspense>
        )}
      </main>

      {showTabBar ? (
        <MobileTabBar active={route.kind === "shell" ? route.screen : route.kind === "embedded" ? route.tab : "shelf"} />
      ) : null}
    </div>
  );
}
