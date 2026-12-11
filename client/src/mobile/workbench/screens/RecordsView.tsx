import { i18n as uiI18n, useTranslation as useUiTranslation, formatNumber } from "@/i18n";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { ChevronRight, ListChecks } from "lucide-react";
import { getTaskDetail, listTasks } from "@/api/tasks";
import { listAutoDirectorFollowUps } from "@/api/autoDirectorFollowUps";
import { queryKeys } from "@/api/queryKeys";
import { Button } from "@/components/ui/button";
import type { TaskKind, UnifiedTaskSummary } from "@ai-novel/shared/types/task";
import { getNovelEditHref } from "@/lib/novelRoutes";
import { formatStatus, getTaskQueueLevelLabel, getTaskQueueTone, presentTaskField } from "@/pages/tasks/taskCenterUtils";
import { MobileScreen } from "../components/MobileScreen";
import { MobileSkeleton } from "../components/MobileSkeleton";
import { MobileEmpty } from "../components/MobileEmpty";
import { cn } from "@/lib/utils";

function formatMobileTaskStatus(task: UnifiedTaskSummary): string {
  const queueLabel = getTaskQueueLevelLabel(task);
  return getTaskQueueTone(task) === "neutral" ? formatStatus(task.status) : queueLabel;
}

function dotToneFor(task: UnifiedTaskSummary): string {
  if (task.status === "failed") {
    return "bg-destructive";
  }
  if (task.status === "waiting_approval") {
    return "bg-warning";
  }
  if (task.status === "running") {
    return "bg-success";
  }
  return "bg-muted-foreground/45";
}

function MobileRecord({ task }: { task: UnifiedTaskSummary }) {
  useUiTranslation("mobile");
  const percent = Math.round(task.progress <= 1 ? task.progress * 100 : task.progress);
  const clampedPercent = Math.min(100, Math.max(0, percent));
  const isActive = task.status === "running" || task.status === "queued" || task.status === "waiting_approval";
  const currentLabel = presentTaskField(task, "currentItemLabel") ?? presentTaskField(task, "currentStage");

  return (
    <article className="py-4">
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className={cn("mt-[7px] h-2 w-2 shrink-0 rounded-full", dotToneFor(task))} />
        <div className="min-w-0 flex-1">
          <h2 className="text-[15px] font-medium leading-6 text-foreground">{presentTaskField(task, "title")}</h2>
          <p className="mt-0.5 text-[12px] leading-5 text-muted-foreground">
            {formatMobileTaskStatus(task)}
            {isActive ? ` · ${formatNumber(percent)}%` : null}
          </p>
          {currentLabel ? (
            <p className="mt-1 truncate text-[12.5px] leading-5 text-foreground/70">{currentLabel}</p>
          ) : null}
          {task.lastError ? (
            <p className="mt-1.5 rounded-lg bg-destructive/5 px-2.5 py-1.5 text-[12px] leading-5 text-destructive">
              {task.lastError}
            </p>
          ) : null}
          <Link
            to={task.sourceRoute}
            className="mt-2 inline-flex items-center gap-0.5 text-[13px] text-foreground underline decoration-foreground/25 underline-offset-4"
          >
            {uiI18n.t("openSourcePage", { ns: "mobile" })}
            <ChevronRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
        </div>
      </div>
      {isActive ? (
        <div className="ml-5 mt-2.5 h-[2px] overflow-hidden rounded-full bg-muted">
          <div className="h-full rounded-full bg-foreground/45" style={{ width: `${clampedPercent}%` }} />
        </div>
      ) : null}
    </article>
  );
}

function LinkedRecord({ kind, id }: { kind: TaskKind; id: string }) {
  useUiTranslation("mobile");
  const detail = useQuery({
    queryKey: queryKeys.tasks.detail(kind, id),
    queryFn: () => getTaskDetail(kind, id),
    retry: false,
    refetchInterval: (query) => {
      const status = query.state.data?.data?.status;
      return status === "running" || status === "queued" ? 5000 : false;
    },
  });
  return (
    <MobileScreen
      eyebrow={uiI18n.t("eyebrowRecords", { ns: "mobile" })}
      title={uiI18n.t("completion.recordDetails", { ns: "mobile" })}
    >
      {detail.isLoading ? <MobileSkeleton rows={1} /> : null}
      {detail.isError ? (
        <p role="alert" className="rounded-xl bg-destructive/5 px-4 py-3 text-[13px] text-destructive">
          {uiI18n.t("recordsLoadFailed", { ns: "mobile" })}
          <Button variant="ghost" size="sm" onClick={() => void detail.refetch()}>
            {uiI18n.t("reload", { ns: "mobile" })}
          </Button>
        </p>
      ) : null}
      {detail.isSuccess && !detail.data.data ? (
        <p role="status" className="text-[13px] text-muted-foreground">
          {uiI18n.t("completion.recordNotFound", { ns: "mobile" })}
        </p>
      ) : null}
      {detail.data?.data ? <MobileRecord task={detail.data.data} /> : null}
      <Button asChild variant="outline" className="h-11 w-full rounded-xl text-[14px]">
        <Link to="/tasks">{uiI18n.t("completion.allRecords", { ns: "mobile" })}</Link>
      </Button>
    </MobileScreen>
  );
}

export function RecordsView() {
  useUiTranslation("mobile");
  const [params] = useSearchParams();
  const kind = params.get("kind") as TaskKind | null;
  const id = params.get("id");
  return kind && id ? <LinkedRecord kind={kind} id={id} /> : <MobileRecordList />;
}

function MobileRecordList() {
  useUiTranslation("mobile");
  const [cursor, setCursor] = useState<string>();
  const query = useQuery({
    queryKey: ["mobileRecords", cursor],
    queryFn: () => listTasks({ limit: 30, cursor }),
    refetchInterval: 5000,
  });
  const data = query.data?.data;

  return (
    <MobileScreen
      eyebrow={uiI18n.t("eyebrowRecords", { ns: "mobile" })}
      title={uiI18n.t("runHistory", { ns: "mobile" })}
      description={uiI18n.t("runHistoryDescription", { ns: "mobile" })}
    >
      {query.isError ? (
        <p role="alert" className="rounded-xl bg-destructive/5 px-4 py-3 text-[13px] text-destructive">
          {uiI18n.t("recordsLoadFailed", { ns: "mobile" })}
          <Button variant="ghost" size="sm" onClick={() => void query.refetch()}>
            {uiI18n.t("reload", { ns: "mobile" })}
          </Button>
        </p>
      ) : null}

      {query.isPending ? <MobileSkeleton rows={3} /> : null}

      {data && data.items.length > 0 ? (
        <div className="divide-y divide-border/50">
          {data.items.map((task) => (
            <MobileRecord key={`${task.kind}:${task.id}`} task={task} />
          ))}
        </div>
      ) : null}

      {data && data.items.length === 0 ? (
        <MobileEmpty
          icon={<ListChecks className="h-6 w-6" />}
          title={uiI18n.t("noRunRecords", { ns: "mobile" })}
          description={uiI18n.t("runHistoryDescription", { ns: "mobile" })}
        />
      ) : null}

      {data?.nextCursor || cursor ? (
        <div className="flex items-center gap-2">
          {data?.nextCursor ? (
            <Button
              variant="outline"
              className="h-11 flex-1 rounded-xl text-[13px]"
              onClick={() => setCursor(data.nextCursor!)}
            >
              {uiI18n.t("nextPage", { ns: "mobile" })}
            </Button>
          ) : null}
          {cursor ? (
            <Button
              variant="ghost"
              className="h-11 flex-1 rounded-xl text-[13px] text-muted-foreground"
              onClick={() => setCursor(undefined)}
            >
              {uiI18n.t("backToLatestRecords", { ns: "mobile" })}
            </Button>
          ) : null}
        </div>
      ) : null}
    </MobileScreen>
  );
}

export function NotificationsView() {
  useUiTranslation("mobile");
  const query = useQuery({
    queryKey: ["mobileNotifications"],
    queryFn: () => listAutoDirectorFollowUps({ page: 1, pageSize: 50 }),
    refetchInterval: 10000,
  });
  const items = query.data?.data?.items ?? [];

  return (
    <MobileScreen
      eyebrow={uiI18n.t("eyebrowRecords", { ns: "mobile" })}
      title={uiI18n.t("notificationsAndFollowUps", { ns: "mobile" })}
    >
      {query.isError ? (
        <p role="alert" className="rounded-xl bg-destructive/5 px-4 py-3 text-[13px] text-destructive">
          {uiI18n.t("notificationsLoadFailed", { ns: "mobile" })}
          <Button variant="ghost" size="sm" onClick={() => void query.refetch()}>
            {uiI18n.t("reload", { ns: "mobile" })}
          </Button>
        </p>
      ) : null}

      {query.isPending ? <MobileSkeleton rows={2} /> : null}

      {items.length > 0 ? (
        <div className="divide-y divide-border/50">
          {items.map((item) => (
            <article
              key={`${item.itemType}:${item.directorTaskId}:${item.autoApprovalRecordId ?? ""}`}
              className="py-4"
            >
              <div className="flex items-start gap-3">
                <span aria-hidden="true" className="mt-[7px] h-2 w-2 shrink-0 rounded-full bg-warning" />
                <div className="min-w-0 flex-1">
                  <h2 className="text-[15px] font-medium leading-6 text-foreground">
                    {item.novelTitle || item.taskTitle}
                  </h2>
                  <p className="mt-0.5 text-[12.5px] leading-5 text-foreground/75">{item.reasonLabel}</p>
                  <p className="mt-1 text-[12.5px] leading-5 text-muted-foreground">{item.followUpSummary}</p>
                  {item.novelId ? (
                    <Link
                      to={getNovelEditHref(item.novelId)}
                      className="mt-2 inline-flex items-center gap-0.5 text-[13px] text-foreground underline decoration-foreground/25 underline-offset-4"
                    >
                      {uiI18n.t("openNovel", { ns: "mobile" })}
                      <ChevronRight className="h-3.5 w-3.5" aria-hidden />
                    </Link>
                  ) : (
                    <p className="mt-1.5 text-[12px] text-muted-foreground">
                      {uiI18n.t("viewBookResultOnDesktop", { ns: "mobile" })}
                    </p>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : null}

      {!query.isPending && items.length === 0 ? (
        <MobileEmpty icon={<ListChecks className="h-6 w-6" />} title={uiI18n.t("noFollowUpNotifications", { ns: "mobile" })} />
      ) : null}
    </MobileScreen>
  );
}
