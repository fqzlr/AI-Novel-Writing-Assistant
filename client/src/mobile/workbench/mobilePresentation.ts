import type { ParseKeys } from "i18next";

export type MobileStatusTone = "active" | "waiting" | "failed" | "idle";

export interface MobileStatusPresentation {
  labelKey: ParseKeys<"mobile">;
  tone: MobileStatusTone;
}

interface TaskStatusInput {
  status?: "queued" | "running" | "waiting_approval" | "succeeded" | "failed" | "cancelled" | null;
  pendingManualRecovery?: boolean;
}

/** One shared reading of a production task, so shelf, records and chapter agree. */
export function presentMobileTaskStatus(task?: TaskStatusInput | null): MobileStatusPresentation | null {
  if (!task) {
    return null;
  }
  if (task.pendingManualRecovery) {
    return { labelKey: "takeoverActionRequired", tone: "failed" };
  }
  switch (task.status) {
    case "running":
      return { labelKey: "taskRunning", tone: "active" };
    case "queued":
      return { labelKey: "statusQueued", tone: "idle" };
    case "waiting_approval":
      return { labelKey: "taskAwaitingConfirmation", tone: "waiting" };
    case "failed":
      return { labelKey: "taskFailed", tone: "failed" };
    case "succeeded":
      return { labelKey: "statusCompleted", tone: "idle" };
    case "cancelled":
      return { labelKey: "statusPaused", tone: "idle" };
    default:
      return null;
  }
}

export const STATUS_TONE_CLASS: Record<MobileStatusTone, string> = {
  active: "bg-success",
  waiting: "bg-warning",
  failed: "bg-destructive",
  idle: "bg-muted-foreground/50",
};

export function countWords(content?: string | null): number {
  return content ? content.replace(/\s+/g, "").length : 0;
}
