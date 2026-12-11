import type { ParseKeys } from "i18next";
import type { ReactNode } from "react";
import {
  Feather,
  GitBranch,
  Globe2,
  Image as ImageIcon,
  Library,
  ListTree,
  MessageSquare,
  Plus,
  Radar,
  ShieldCheck,
  Tags,
  Type,
  Users,
  type LucideIcon,
} from "lucide-react";
import { Link } from "react-router-dom";
import { useTranslation } from "@/i18n";
import { Button } from "@/components/ui/button";
import { MobileScreen } from "../components/MobileScreen";
import { MobileSection } from "../components/MobileSection";
import { MobileRow } from "../components/MobileRow";

interface ToolTile {
  to: string;
  label: ParseKeys<"navigation">;
  descKey: "toolOpeningChatDesc" | "toolBookAnalysisDesc" | "toolOutlinesDesc" | "toolMarketRadarDesc";
  icon: LucideIcon;
}

const PRIMARY_TOOLS: ToolTile[] = [
  { to: "/novels/opening-chat", label: "openingChat", descKey: "toolOpeningChatDesc", icon: MessageSquare },
  { to: "/book-analysis", label: "bookAnalysis", descKey: "toolBookAnalysisDesc", icon: Library },
  { to: "/outlines", label: "outlines", descKey: "toolOutlinesDesc", icon: ListTree },
  { to: "/market-radar", label: "marketRadar", descKey: "toolMarketRadarDesc", icon: Radar },
];

const ASSET_ROWS: Array<{ to: string; label: ParseKeys<"navigation">; icon: LucideIcon }> = [
  { to: "/genres", label: "genres", icon: Tags },
  { to: "/story-modes", label: "storyModes", icon: GitBranch },
  { to: "/titles", label: "titles", icon: Type },
  { to: "/worlds", label: "worlds", icon: Globe2 },
  { to: "/base-characters", label: "characters", icon: Users },
  { to: "/knowledge", label: "knowledge", icon: Library },
  { to: "/style-engine", label: "styleEngine", icon: Feather },
  { to: "/anti-ai-rules", label: "antiAiRules", icon: ShieldCheck },
];

function ToolTileLink({ tile, children }: { tile: ToolTile; children: ReactNode }) {
  return (
    <Link
      to={tile.to}
      className="flex min-h-[104px] flex-col justify-between gap-6 rounded-2xl bg-muted/45 p-3.5 transition-colors duration-150 active:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {children}
    </Link>
  );
}

export function ToolsScreen() {
  const { t } = useTranslation("mobile");
  const { t: tNav } = useTranslation("navigation");

  return (
    <MobileScreen eyebrow={t("eyebrowTools")} title={t("toolsTitle")} description={t("toolsDescription")}>
      <div className="grid grid-cols-2 gap-2">
        {PRIMARY_TOOLS.map((tile) => {
          const Icon = tile.icon;
          return (
            <ToolTileLink key={tile.to} tile={tile}>
              <Icon className="h-[18px] w-[18px] text-foreground/55" strokeWidth={1.8} aria-hidden />
              <span>
                <span className="block text-[14.5px] font-medium leading-5 text-foreground">{tNav(tile.label)}</span>
                <span className="mt-0.5 block text-[11.5px] leading-4 text-muted-foreground">{t(tile.descKey)}</span>
              </span>
            </ToolTileLink>
          );
        })}
      </div>

      <MobileSection title={t("groupWrite")}>
        <MobileRow to="/comic" title={tNav("comic")} leading={<ImageIcon />} />
      </MobileSection>

      <MobileSection title={t("groupAssets")}>
        {ASSET_ROWS.map((row) => {
          const Icon = row.icon;
          return <MobileRow key={row.to} to={row.to} title={tNav(row.label)} leading={<Icon />} />;
        })}
      </MobileSection>

      <Button asChild variant="outline" className="h-11 w-full rounded-xl text-[14px]">
        <Link to="/novels/create">
          <Plus className="mr-1 h-4 w-4" aria-hidden />
          {t("startCreating")}
        </Link>
      </Button>
    </MobileScreen>
  );
}
