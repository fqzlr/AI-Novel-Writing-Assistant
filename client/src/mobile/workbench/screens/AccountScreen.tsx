import type { ParseKeys } from "i18next";
import { useTranslation } from "@/i18n";
import LanguageSelect from "@/components/i18n/LanguageSelect";
import { MobileScreen } from "../components/MobileScreen";
import { MobileSection } from "../components/MobileSection";
import { MobileRow } from "../components/MobileRow";

const ACCOUNT_GROUPS: Array<{ titleKey: "groupConfig" | "groupHelp"; items: Array<{ to: string; label: ParseKeys<"navigation"> }> }> = [
  {
    titleKey: "groupConfig",
    items: [
      { to: "/settings", label: "settings" },
      { to: "/prompt-workbench", label: "prompts" },
    ],
  },
  {
    titleKey: "groupHelp",
    items: [
      { to: "/help", label: "guide" },
    ],
  },
];

export function AccountScreen() {
  const { t } = useTranslation("mobile");
  const { t: tNav } = useTranslation("navigation");

  return (
    <MobileScreen title={t("accountTitle")} description={t("accountDescription")}>
      {ACCOUNT_GROUPS.map((group) => (
        <MobileSection key={group.titleKey} title={t(group.titleKey)}>
          {group.items.map((item) => (
            <MobileRow key={item.to} to={item.to} title={tNav(item.label)} />
          ))}
        </MobileSection>
      ))}
      <MobileSection title={t("groupLanguage")}>
        <div className="flex min-h-11 items-center justify-between gap-3 py-3">
          <span className="text-base text-foreground">{t("languageLabel")}</span>
          <LanguageSelect compact />
        </div>
      </MobileSection>
    </MobileScreen>
  );
}
