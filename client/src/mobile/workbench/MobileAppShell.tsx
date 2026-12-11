import { Suspense, useEffect } from "react";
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
import { WorldListScreen } from "./screens/world/WorldListScreen";
import { WorldWorkspaceScreen } from "./screens/world/WorldWorkspaceScreen";
import { WorldCreateScreen } from "./screens/world/WorldCreateScreen";

const TAB_BAR_PADDING = "pb-[calc(3.9rem+env(safe-area-inset-bottom))]";

export function MobileAppShell() {
  const location = useLocation();
  const navigate = useNavigate();
  const { t } = useTranslation("mobile");
  const route = resolveMobileRoute(location.pathname);

  // Tab switches start at the top of the new screen instead of inheriting the
  // previous scroll offset.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  if (route.kind === "chapter") {
    return <ChapterScreen novelId={route.novelId} chapterId={route.chapterId} />;
  }

  // The world workspace owns its sticky header and section switcher.
  if (route.kind === "world" && route.worldId) {
    return <WorldWorkspaceScreen worldId={route.worldId} />;
  }

  // The wizard owns its header and sticky action bar, without the tab bar.
  if (route.kind === "worldCreate") {
    return <WorldCreateScreen />;
  }

  // The book workspace renders its own sticky header (title, step nav, tools),
  // so the shell stays out of the way here.
  if (route.kind === "novel") {
    return (
      <div className="min-h-dvh bg-background text-foreground">
        <Suspense fallback={<AppRouteFallback />}>
          <Outlet />
        </Suspense>
      </div>
    );
  }

  const embeddedHasTabBar = route.kind === "embedded" && Boolean(route.tab);
  const isWorldList = route.kind === "world";
  // Creating a book is a focused task: no tab bar competing with the submit action.
  const showTabBar = route.kind === "shell" || embeddedHasTabBar || isWorldList;
  const showBackBar = route.kind === "create" || route.kind === "embedded";

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      {showBackBar ? (
        <div className="sticky top-0 z-30 bg-background/85 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
          <div className="mx-auto flex w-full max-w-[34rem] items-center gap-1 px-3 py-0.5">
            <button
              type="button"
              onClick={() => (location.key === "default" ? navigate("/novels") : navigate(-1))}
              className="-ml-1 flex h-10 w-10 items-center justify-center rounded-full text-foreground transition-colors duration-150 active:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label={t("goBack")}
            >
              <ArrowLeft className="h-[18px] w-[18px]" aria-hidden />
            </button>
            <span className="truncate text-[13px] text-muted-foreground">{t("workbenchTitle")}</span>
          </div>
        </div>
      ) : null}

      <main className={cn("min-w-0 flex-1", !showBackBar && "pt-[env(safe-area-inset-top)]", showTabBar && TAB_BAR_PADDING)}>
        {route.kind === "shell" ? (
          <div key={route.screen} className="mobile-screen-in">
            {route.screen === "shelf" ? (
              <ShelfScreen />
            ) : route.screen === "records" ? (
              <RecordsScreen />
            ) : route.screen === "tools" ? (
              <ToolsScreen />
            ) : (
              <AccountScreen />
            )}
          </div>
        ) : route.kind === "create" ? (
          <div className="mobile-screen-in">
            <CreateNovelScreen />
          </div>
        ) : isWorldList ? (
          <div key="world-list" className="mobile-screen-in">
            <WorldListScreen />
          </div>
        ) : (
          <Suspense fallback={<AppRouteFallback />}>
            <Outlet />
          </Suspense>
        )}
      </main>

      {showTabBar ? (
        <MobileTabBar
          active={
            route.kind === "shell"
              ? route.screen
              : route.kind === "embedded"
                ? route.tab
                : isWorldList
                  ? "tools"
                  : "shelf"
          }
        />
      ) : null}
    </div>
  );
}
