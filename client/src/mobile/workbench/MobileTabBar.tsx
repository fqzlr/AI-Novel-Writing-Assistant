import { BookOpenText, LayoutGrid, ListTodo, UserRound } from "lucide-react";
import { Link } from "react-router-dom";
import { useTranslation } from "@/i18n";
import { cn } from "@/lib/utils";
import type { MobileTabKey } from "./mobileRoutes";

const TABS: Array<{ key: MobileTabKey; to: string; labelKey: "tabShelf" | "tabRecords" | "tabTools" | "tabAccount"; icon: typeof BookOpenText }> = [
  { key: "shelf", to: "/novels", labelKey: "tabShelf", icon: BookOpenText },
  { key: "records", to: "/tasks", labelKey: "tabRecords", icon: ListTodo },
  { key: "tools", to: "/mobile/tools", labelKey: "tabTools", icon: LayoutGrid },
  { key: "account", to: "/mobile/account", labelKey: "tabAccount", icon: UserRound },
];

export function MobileTabBar({ active }: { active: MobileTabKey | null }) {
  const { t } = useTranslation("mobile");

  return (
    <nav
      aria-label={t("tabBarLabel")}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border/70 bg-background/95 pb-[max(0.375rem,env(safe-area-inset-bottom))] backdrop-blur"
    >
      <ul className="mx-auto flex w-full max-w-xl items-stretch">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = active === tab.key;
          return (
            <li key={tab.key} className="flex-1">
              <Link
                to={tab.to}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "flex min-h-12 flex-col items-center justify-center gap-1 rounded-md py-1.5 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  isActive ? "font-medium text-foreground" : "text-muted-foreground",
                )}
              >
                <Icon className="h-5 w-5" aria-hidden />
                <span>{t(tab.labelKey)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
