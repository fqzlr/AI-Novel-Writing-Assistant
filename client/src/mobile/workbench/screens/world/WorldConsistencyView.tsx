import { useMemo, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { ChevronRight, ShieldCheck } from "lucide-react";
import type { WorldConsistencyIssue, WorldConsistencyReport } from "@ai-novel/shared/types/world";
import { checkWorldConsistency, patchWorldConsistencyIssue } from "@/api/world";
import { useLLMStore } from "@/store/llmStore";
import { useTranslation } from "@/i18n";
import { MobileEmpty } from "../../components/MobileEmpty";
import { MobileSheet } from "../../components/MobileSheet";
import {
  localizeConsistencyField,
  localizeConsistencyIssueDetail,
  localizeConsistencyIssueMessage,
  localizeConsistencyIssueTitle,
  localizeConsistencySeverity,
  localizeConsistencySource,
  localizeConsistencyStatus,
} from "@/pages/worlds/worldConsistencyUi";
import { MobileBlock, MobileStatusDot } from "./worldMobileUi";

interface WorldConsistencyViewProps {
  worldId: string;
  report: WorldConsistencyReport | null;
  issues: WorldConsistencyIssue[];
  invalidate: () => Promise<void>;
}

export function WorldConsistencyView({ worldId, report, issues, invalidate }: WorldConsistencyViewProps) {
  const { t } = useTranslation("mobile");
  const llm = useLLMStore();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [activeIssueId, setActiveIssueId] = useState<string | null>(null);

  const openIssues = useMemo(() => issues.filter((issue) => issue.status === "open"), [issues]);
  const activeIssue = useMemo(() => {
    if (issues.length === 0) {
      return null;
    }
    return issues.find((issue) => issue.id === activeIssueId) ?? openIssues[0] ?? issues[0];
  }, [activeIssueId, issues, openIssues]);

  const checkMutation = useMutation({
    mutationFn: () => checkWorldConsistency(worldId, { provider: llm.provider, model: llm.model }),
    onSuccess: invalidate,
  });

  const patchMutation = useMutation({
    mutationFn: (payload: { issueId: string; status: "open" | "resolved" | "ignored" }) =>
      patchWorldConsistencyIssue(worldId, payload.issueId, payload.status),
    onSuccess: async () => {
      setSheetOpen(false);
      await invalidate();
    },
  });

  const errorCount = issues.filter((issue) => issue.severity === "error").length;
  const warnCount = issues.filter((issue) => issue.severity === "warn").length;
  const handledCount = issues.filter((issue) => issue.status !== "open").length;

  return (
    <div className="space-y-5">
      <section className="rounded-2xl bg-primary/[0.055] p-4">
        <p className="text-[14px] font-medium text-foreground">{t("worldConsistencyRun")}</p>
        <p className="mt-1 text-[12.5px] leading-[1.65] text-muted-foreground">{t("worldConsistencyIntro")}</p>
        <button
          type="button"
          onClick={() => checkMutation.mutate()}
          disabled={checkMutation.isPending}
          className="mt-3 h-10 w-full rounded-xl bg-primary text-[13.5px] font-medium text-primary-foreground transition-opacity active:opacity-85 disabled:opacity-60"
        >
          {checkMutation.isPending ? t("worldConsistencyRunning") : t("worldConsistencyRun")}
        </button>
      </section>

      {report ? (
        <section className="rounded-2xl bg-muted/40 p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[14px] font-medium text-foreground">{localizeConsistencyStatus(report.status)}</p>
              <p className="mt-1 text-[12.5px] leading-[1.7] text-muted-foreground">{report.summary}</p>
            </div>
            <div className="shrink-0 text-right">
              <p className="text-[28px] font-semibold leading-8 tabular-nums text-foreground">{report.score}</p>
              <p className="text-[10.5px] text-muted-foreground">{t("worldConsistencyScore")}</p>
            </div>
          </div>
          <p className="mt-3 border-t border-border/40 pt-3 text-[11.5px] text-muted-foreground">
            {t("worldConsistencyOpen", { count: openIssues.length })} · {t("worldConsistencyCritical", { count: errorCount })} ·{" "}
            {t("worldConsistencyWarnings", { count: warnCount })} · {t("worldConsistencyHandled", { count: handledCount })}
          </p>
        </section>
      ) : (
        <MobileEmpty
          icon={<ShieldCheck aria-hidden />}
          title={t("worldConsistencyEmptyTitle")}
          description={t("worldConsistencyEmptyDescription")}
        />
      )}

      {issues.length > 0 ? (
        <MobileBlock label={t("worldConsistencyIssues")}>
          <div className="space-y-1">
            {issues.map((issue) => (
              <button
                key={issue.id}
                type="button"
                onClick={() => {
                  setActiveIssueId(issue.id);
                  setSheetOpen(true);
                }}
                className="-mx-2 flex w-full items-start gap-2.5 rounded-xl px-2 py-2.5 text-left transition-colors active:bg-background/60"
              >
                <span className="mt-1.5">
                  <MobileStatusDot
                    tone={issue.severity === "error" ? "danger" : issue.severity === "warn" ? "warning" : "primary"}
                  />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] leading-5 text-foreground">{localizeConsistencyIssueTitle(issue.code)}</span>
                  <span className="mt-0.5 block text-[11.5px] text-muted-foreground">
                    {localizeConsistencySeverity(issue.severity)} · {localizeConsistencyField(issue.targetField)} ·{" "}
                    {localizeConsistencyStatus(issue.status)}
                  </span>
                </span>
                <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground/50" aria-hidden />
              </button>
            ))}
          </div>
        </MobileBlock>
      ) : report ? (
        <p className="rounded-xl bg-primary/[0.055] px-3.5 py-3 text-[12.5px] text-muted-foreground">
          {t("worldConsistencyNoIssues")}
        </p>
      ) : null}

      <MobileSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title={activeIssue ? localizeConsistencyIssueTitle(activeIssue.code) : t("worldConsistencyIssues")}
        description={activeIssue ? localizeConsistencySeverity(activeIssue.severity) : undefined}
        closeLabel={t("worldClose")}
      >
        {activeIssue ? (
          <div className="space-y-4 px-3 pb-2">
            <p className="text-[13.5px] leading-[1.7] text-foreground">{localizeConsistencyIssueMessage(activeIssue)}</p>
            <p className="rounded-xl bg-muted/50 p-3.5 text-[12.5px] leading-[1.7] text-muted-foreground">
              {localizeConsistencyIssueDetail(activeIssue) ?? t("worldConsistencyReviewHint")}
            </p>
            <div className="grid grid-cols-2 gap-2 text-[11.5px]">
              <div className="rounded-xl bg-muted/50 p-3">
                <p className="text-muted-foreground">{t("worldConsistencySource")}</p>
                <p className="mt-1 font-medium text-foreground">{localizeConsistencySource(activeIssue.source)}</p>
              </div>
              <div className="rounded-xl bg-muted/50 p-3">
                <p className="text-muted-foreground">{t("worldConsistencyField")}</p>
                <p className="mt-1 font-medium text-foreground">{localizeConsistencyField(activeIssue.targetField)}</p>
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => patchMutation.mutate({ issueId: activeIssue.id, status: "resolved" })}
                disabled={patchMutation.isPending || activeIssue.status === "resolved"}
                className="h-11 flex-1 rounded-xl bg-primary text-[13.5px] font-medium text-primary-foreground transition-opacity active:opacity-85 disabled:opacity-50"
              >
                {t("worldConsistencyResolve")}
              </button>
              <button
                type="button"
                onClick={() => patchMutation.mutate({ issueId: activeIssue.id, status: "ignored" })}
                disabled={patchMutation.isPending || activeIssue.status === "ignored"}
                className="h-11 flex-1 rounded-xl bg-muted/60 text-[13.5px] font-medium text-foreground transition-colors active:bg-muted disabled:opacity-50"
              >
                {t("worldConsistencyIgnore")}
              </button>
            </div>
          </div>
        ) : null}
      </MobileSheet>
    </div>
  );
}
