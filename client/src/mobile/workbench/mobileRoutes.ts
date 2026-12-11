import { matchPath } from "react-router-dom";

export type MobileTabKey = "shelf" | "records" | "tools" | "account";

export type MobileRoute =
  | { kind: "shell"; screen: MobileTabKey }
  | { kind: "create" }
  | { kind: "chapter"; novelId: string; chapterId: string }
  | { kind: "novel"; novelId: string }
  | { kind: "world"; worldId: string | null }
  | { kind: "worldCreate" }
  | { kind: "embedded"; tab: MobileTabKey | null };

const SHELL_ROUTES: Array<{ pattern: string; screen: MobileTabKey }> = [
  { pattern: "/", screen: "shelf" },
  { pattern: "/novels", screen: "shelf" },
  { pattern: "/tasks", screen: "records" },
  { pattern: "/lab/director", screen: "records" },
  { pattern: "/auto-director/follow-ups", screen: "records" },
  { pattern: "/mobile/tools", screen: "tools" },
  { pattern: "/mobile/account", screen: "account" },
];

const NOVEL_ROUTE_PATTERNS = [
  "/novels/:id/edit",
  "/novels/:id/preview",
  "/novels/:id/simple",
  "/novels/:id/story",
  "/novels/:id/ai-usage",
  "/novels/:id/revision",
  "/lab/director/:id",
];

const TOOL_ROUTE_PREFIXES = [
  "/market-radar",
  "/book-analysis",
  "/comic",
  "/drama",
  "/outlines",
  "/genres",
  "/story-modes",
  "/titles",
  "/knowledge",
  "/worlds",
  "/style-engine",
  "/anti-ai-rules",
  "/base-characters",
];

const ACCOUNT_ROUTE_PREFIXES = ["/settings", "/prompt-workbench", "/help"];

function resolveTabForPath(pathname: string): MobileTabKey | null {
  if (pathname.startsWith("/novels") || pathname.startsWith("/outlines")) {
    return "shelf";
  }
  if (pathname.startsWith("/tasks") || pathname.startsWith("/auto-director")) {
    return "records";
  }
  if (TOOL_ROUTE_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))) {
    return "tools";
  }
  if (ACCOUNT_ROUTE_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))) {
    return "account";
  }
  return null;
}

export function resolveMobileRoute(pathname: string): MobileRoute {
  const shellMatch = SHELL_ROUTES.find((route) => route.pattern === pathname);
  if (shellMatch) {
    return { kind: "shell", screen: shellMatch.screen };
  }

  if (pathname === "/novels/create" || pathname === "/create" || pathname === "/novels/auto-director") {
    return { kind: "create" };
  }

  if (pathname === "/worlds/generator") {
    return { kind: "worldCreate" };
  }

  if (pathname === "/worlds") {
    return { kind: "world", worldId: null };
  }

  const worldMatch = matchPath("/worlds/:id/workspace", pathname);
  if (worldMatch?.params.id) {
    return { kind: "world", worldId: decodeURIComponent(worldMatch.params.id) };
  }

  const chapterMatch = matchPath("/novels/:id/chapters/:chapterId", pathname);
  if (chapterMatch?.params.id && chapterMatch.params.chapterId) {
    return {
      kind: "chapter",
      novelId: decodeURIComponent(chapterMatch.params.id),
      chapterId: decodeURIComponent(chapterMatch.params.chapterId),
    };
  }

  for (const pattern of NOVEL_ROUTE_PATTERNS) {
    const match = matchPath(pattern, pathname);
    const novelId = match?.params.id;
    if (novelId) {
      return { kind: "novel", novelId: decodeURIComponent(novelId) };
    }
  }

  return { kind: "embedded", tab: resolveTabForPath(pathname) };
}

export function isMobileNovelRoute(pathname: string): boolean {
  return resolveMobileRoute(pathname).kind === "novel";
}
