// src/pages/novels/novelEditor/navigation/policy.ts
var NOVEL_WORKSPACE_FLOW_STEPS = [
  { key: "basic", label: "\u9879\u76EE\u8BBE\u5B9A" },
  { key: "story_macro", label: "\u6545\u4E8B\u5B8F\u89C2\u89C4\u5212" },
  { key: "world", label: "\u4E16\u754C\u89C2\u51C6\u5907" },
  { key: "character", label: "\u89D2\u8272\u51C6\u5907" },
  { key: "outline", label: "\u5377\u6218\u7565 / \u5377\u9AA8\u67B6" },
  { key: "structured", label: "\u8282\u594F / \u62C6\u7AE0" },
  { key: "chapter", label: "\u7AE0\u8282\u6267\u884C" },
  { key: "pipeline", label: "\u8D28\u91CF\u4FEE\u590D" }
];
var NOVEL_WORKSPACE_TOOL_TABS = [
  { key: "history", label: "\u7248\u672C\u5386\u53F2" }
];
var NOVEL_WORKSPACE_TAB_SET = /* @__PURE__ */ new Set([
  ...NOVEL_WORKSPACE_FLOW_STEPS.map((item) => item.key),
  ...NOVEL_WORKSPACE_TOOL_TABS.map((item) => item.key)
]);

// src/pages/novels/novelEditor/director/stateProjection.ts
function mapDashboardModeToTakeoverMode(mode) {
  switch (mode) {
    case "running":
    case "queued":
    case "completed":
      return "running";
    case "waiting_user":
      return "waiting";
    case "recovering":
      return "action_required";
    case "failed":
      return "failed";
    case "idle":
      return "loading";
    default:
      return null;
  }
}
function resolveDirectorConsistencyIssue(input) {
  if (input.checkpointType !== "chapter_batch_ready") {
    return null;
  }
  if (input.characterCount === 0) {
    return "missing_characters";
  }
  if (input.chapterCount === 0) {
    return "missing_chapters";
  }
  return null;
}
function takeoverDismissStorageKey(novelId) {
  return `novel-edit:takeover-dismissed:${novelId}`;
}
function resolveActiveStructuredOutlineChapterId(snapshot) {
  if (!snapshot) {
    return "";
  }
  const activeRuntimeStep = snapshot.runtime?.steps.find((step) => step.idempotencyKey === snapshot.activeStep?.idempotencyKey);
  if (activeRuntimeStep?.nodeKey === "structured_outline.chapter_detail_bundle" && activeRuntimeStep.targetType === "chapter" && activeRuntimeStep.targetId?.trim()) {
    return activeRuntimeStep.targetId.trim();
  }
  const latestStructuredChapterStep = [...snapshot.runtime?.steps ?? []].reverse().find((step) => step.nodeKey === "structured_outline.chapter_detail_bundle" && step.status === "running" && step.targetType === "chapter" && step.targetId?.trim());
  return latestStructuredChapterStep?.targetId?.trim() ?? "";
}

// src/pages/novels/novelEditor/production/backgroundActivities.ts
function parsePipelineBackgroundActivities(payload) {
  if (!payload?.trim()) {
    return [];
  }
  try {
    const parsed = JSON.parse(payload);
    return (parsed.backgroundSync?.activities ?? []).flatMap((item) => {
      if (!item || typeof item !== "object") {
        return [];
      }
      const kind = item.kind;
      const status = item.status;
      if (kind !== "character_dynamics" && kind !== "state_snapshot" && kind !== "payoff_ledger" && kind !== "character_resources" || status !== "running" && status !== "failed" || typeof item.chapterId !== "string" || !item.chapterId.trim() || typeof item.updatedAt !== "string" || !item.updatedAt.trim()) {
        return [];
      }
      const activity = {
        kind,
        status,
        chapterId: item.chapterId.trim(),
        chapterOrder: typeof item.chapterOrder === "number" ? item.chapterOrder : void 0,
        chapterTitle: typeof item.chapterTitle === "string" && item.chapterTitle.trim() ? item.chapterTitle.trim() : void 0,
        updatedAt: item.updatedAt.trim(),
        error: typeof item.error === "string" && item.error.trim() ? item.error.trim() : null
      };
      return [activity];
    }).sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
  } catch {
    return [];
  }
}
export {
  mapDashboardModeToTakeoverMode,
  parsePipelineBackgroundActivities,
  resolveActiveStructuredOutlineChapterId,
  resolveDirectorConsistencyIssue,
  takeoverDismissStorageKey
};
