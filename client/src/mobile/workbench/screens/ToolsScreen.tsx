import type { ParseKeys } from "i18next";
import { useTranslation } from "@/i18n";
import { MobileScreen } from "../components/MobileScreen";
import { MobileSection } from "../components/MobileSection";
import { MobileRow } from "../components/MobileRow";

interface ToolEntry {
  to: string;
  label: ParseKeys<"navigation">;
}

const TOOL_GROUPS: Array<{ titleKey: "groupWrite" | "groupOutline" | "groupAssets"; items: ToolEntry[] }> = [
  {
    titleKey: "groupWrite",
    items: [
      { to: "/novels/opening-chat", label: "openingChat" },
      { to: "/book-analysis", label: "bookAnalysis" },
      { to: "/comic", label: "comic" },
      { to: "/market-radar", label: "marketRadar" },
    ],
  },
  {
    titleKey: "groupOutline",
    items: [
      { to: "/outlines", label: "outlines" },
    ],
  },
  {
    titleKey: "groupAssets",
    items: [
      { to: "/genres", label: "genres" },
      { to: "/story-modes", label: "storyModes" },
      { to: "/titles", label: "titles" },
      { to: "/worlds", label: "worlds" },
      { to: "/base-characters", label: "characters" },
      { to: "/knowledge", label: "knowledge" },
      { to: "/style-engine", label: "styleEngine" },
      { to: "/anti-ai-rules", label: "antiAiRules" },
    ],
  },
];

export function ToolsScreen() {
  const { t } = useTranslation("mobile");
  const { t: tNav } = useTranslation("navigation");

  return (
    <MobileScreen title={t("toolsTitle")} description={t("toolsDescription")}>
      {TOOL_GROUPS.map((group) => (
        <MobileSection key={group.titleKey} title={t(group.titleKey)}>
          {group.items.map((item) => (
            <MobileRow key={item.to} to={item.to} title={tNav(item.label)} />
          ))}
        </MobileSection>
      ))}
    </MobileScreen>
  );
}
