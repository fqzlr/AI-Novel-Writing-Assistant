import { BookOpenText, LayoutGrid, ListChecks, UserRound } from "lucide-react";
import { Link } from "react-router-dom";
import { useTranslation } from "@/i18n";
import { cn } from "@/lib/utils";
import type { MobileTabKey } from "./mobileRoutes";

const TABS: Array<{
  key: MobileTabKey;
  to: string;
  labelKey: "tabShelf" | "tabRecords" | "tabTools" | "tabAccount";
  icon: typeof BookOpenText;
}> = [
  { key: "shelf", to: "/novels", labelKey: "tabShelf", icon: BookOpenText },
  { key: "records", to: "/tasks", labelKey: "tabRecords", icon: ListChecks },
  { key: "tools", to: "/mobile/tools", labelKey: "tabTools", icon: LayoutGrid },
  { key: "account", to: "/mobile/account", labelKey: "tabAccount", icon: UserRound },
];

export function MobileTabBar({ active }: { active: MobileTabKey | null }) {
  const { t } = useTranslation("mobile");

  return (
    <nav
      aria-label={t("tabBarLabel")}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border/60 bg-background/95 pb-[max(0.35rem,env(safe-area-inset-bottom))] backdrop-blur-xl"
    >
      <ul className="mx-auto flex w-full max-w-[34rem] items-stretch px-2">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = active === tab.key;
          return (
            <li key={tab.key} className="flex-1">
              <Link
                to={tab.to}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "flex min-h-[52px] flex-col items-center justify-center gap-[3px] rounded-2xl py-1 text-[11px] transition-transform duration-150 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  isActive ? "text-foreground" : "text-muted-foreground",
                )}
              >
                <span
                  className={cn(
                    "flex h-[26px] w-[46px] items-center justify-center rounded-full transition-colors duration-200",
                    isActive && "bg-foreground/[0.07]",
                  )}
                >
                  <Icon className="h-[19px] w-[19px]" strokeWidth={isActive ? 2.1 : 1.75} aria-hidden />
                </span>
                <span className={cn("leading-4", isActive && "font-medium")}>{t(tab.labelKey)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
