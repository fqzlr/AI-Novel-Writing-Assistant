import type { ParseKeys } from "i18next";
import type { LucideIcon } from "lucide-react";
import { BookOpen, Languages, Settings2, Wand2 } from "lucide-react";
import { useTranslation } from "@/i18n";
import LanguageSelect from "@/components/i18n/LanguageSelect";
import { MobileScreen } from "../components/MobileScreen";
import { MobileSection } from "../components/MobileSection";
import { MobileRow } from "../components/MobileRow";

interface AccountRow {
  to: string;
  label: ParseKeys<"navigation">;
  icon: LucideIcon;
}

const CONFIG_ROWS: AccountRow[] = [
  { to: "/settings", label: "settings", icon: Settings2 },
  { to: "/prompt-workbench", label: "prompts", icon: Wand2 },
];

const HELP_ROWS: AccountRow[] = [
  { to: "/help", label: "guide", icon: BookOpen },
];

function Rows({ rows }: { rows: AccountRow[] }) {
  const { t: tNav } = useTranslation("navigation");
  return (
    <>
      {rows.map((row) => {
        const Icon = row.icon;
        return <MobileRow key={row.to} to={row.to} title={tNav(row.label)} leading={<Icon />} />;
      })}
    </>
  );
}

export function AccountScreen() {
  const { t } = useTranslation("mobile");

  return (
    <MobileScreen eyebrow={t("eyebrowAccount")} title={t("accountTitle")} description={t("accountDescription")}>
      <MobileSection title={t("groupConfig")}>
        <Rows rows={CONFIG_ROWS} />
      </MobileSection>

      <MobileSection title={t("groupLanguage")}>
        <div className="flex min-h-[52px] items-center gap-3 px-4 py-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-background text-foreground/70">
            <Languages className="h-[17px] w-[17px]" aria-hidden />
          </span>
          <span className="min-w-0 flex-1 text-[15px] leading-6 text-foreground">{t("languageLabel")}</span>
          <LanguageSelect compact />
        </div>
      </MobileSection>

      <MobileSection title={t("groupHelp")}>
        <Rows rows={HELP_ROWS} />
      </MobileSection>
    </MobileScreen>
  );
}
