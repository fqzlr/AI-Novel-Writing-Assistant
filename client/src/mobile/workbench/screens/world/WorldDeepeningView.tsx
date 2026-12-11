import { useEffect, useMemo, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { ChevronRight, MessageCircleQuestion } from "lucide-react";
import {
  readWorldAnswerIntegration,
  type WorldDeepeningQuestion,
} from "@ai-novel/shared/types/world";
import { answerWorldDeepeningQuestions, generateWorldDeepeningQuestions } from "@/api/world";
import { useLLMStore } from "@/store/llmStore";
import { useTranslation } from "@/i18n";
import { MobileEmpty } from "../../components/MobileEmpty";
import { collectWorldAnswerDrafts } from "@/pages/worlds/components/workspace/WorldDeepeningTab";
import {
  MOBILE_TEXTAREA_CLASS,
  MobileStatusDot,
} from "./worldMobileUi";

interface WorldDeepeningViewProps {
  worldId: string;
  questions: WorldDeepeningQuestion[];
  invalidate: () => Promise<void>;
  onDirtyChange?: (dirty: boolean) => void;
}

export function WorldDeepeningView({ worldId, questions, invalidate, onDirtyChange }: WorldDeepeningViewProps) {
  const { t } = useTranslation("mobile");
  const llm = useLLMStore();
  const [answerDrafts, setAnswerDrafts] = useState<Record<string, string>>({});
  const [activeQuestionId, setActiveQuestionId] = useState<string | null>(null);
  const [quickOptions, setQuickOptions] = useState<Record<string, string[]>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);

  const activeQuestion = useMemo(() => {
    if (questions.length === 0) {
      return null;
    }
    return questions.find((question) => question.id === activeQuestionId) ?? questions[0];
  }, [activeQuestionId, questions]);

  const activeOptions = activeQuestion
    ? (activeQuestion.quickOptions ?? quickOptions[activeQuestion.id] ?? [])
      .map((option) => option.trim())
      .filter(Boolean)
      .slice(0, 4)
    : [];

  const answeredCount = Object.keys(collectWorldAnswerDrafts(questions, answerDrafts)).length;
  const integration = readWorldAnswerIntegration(activeQuestion?.integratedSummary);

  const generateMutation = useMutation({
    mutationFn: () => generateWorldDeepeningQuestions(worldId, { provider: llm.provider, model: llm.model }),
    onSuccess: async (response) => {
      const next: Record<string, string[]> = {};
      for (const item of response.data ?? []) {
        const options = (item.quickOptions ?? []).map((option) => option.trim()).filter(Boolean).slice(0, 4);
        if (options.length > 0) {
          next[item.id] = options;
        }
      }
      if (Object.keys(next).length > 0) {
        setQuickOptions((prev) => ({ ...prev, ...next }));
      }
      await invalidate();
    },
  });

  const submitMutation = useMutation({
    mutationFn: (answers: Record<string, string>) =>
      answerWorldDeepeningQuestions(
        worldId,
        Object.entries(answers)
          .filter(([, answer]) => answer.trim())
          .map(([questionId, answer]) => ({ questionId, answer })),
        { provider: llm.provider, model: llm.model },
      ),
    onSuccess: async (_response, submitted) => {
      setAnswerDrafts((prev) =>
        Object.fromEntries(Object.entries(prev).filter(([key, value]) => value !== submitted[key])),
      );
      await invalidate();
    },
  });

  const answerDraftCount = Object.keys(answerDrafts).length;

  useEffect(() => {
    onDirtyChange?.(answerDraftCount > 0);
  }, [answerDraftCount, onDirtyChange]);

  const submit = async () => {
    setSubmitError(null);
    try {
      await submitMutation.mutateAsync(collectWorldAnswerDrafts(questions, answerDrafts));
    } catch {
      setSubmitError(t("worldDeepeningSubmitFailed"));
    }
  };

  return (
    <div className="space-y-5">
      <section className="rounded-2xl bg-primary/[0.055] p-4">
        <p className="text-[14px] font-medium text-foreground">{t("worldDeepeningGenerate")}</p>
        <p className="mt-1 text-[12.5px] leading-[1.65] text-muted-foreground">{t("worldDeepeningIntro")}</p>
        <button
          type="button"
          onClick={() => generateMutation.mutate()}
          disabled={generateMutation.isPending}
          className="mt-3 h-10 w-full rounded-xl bg-primary text-[13.5px] font-medium text-primary-foreground transition-opacity active:opacity-85 disabled:opacity-60"
        >
          {generateMutation.isPending ? t("worldDeepeningGenerating") : t("worldDeepeningGenerate")}
        </button>
      </section>

      {questions.length === 0 ? (
        <MobileEmpty
          icon={<MessageCircleQuestion aria-hidden />}
          title={t("worldDeepeningEmptyTitle")}
          description={t("worldDeepeningEmptyDescription")}
        />
      ) : (
        <>
          <div className="flex items-baseline justify-between gap-2 px-1">
            <h3 className="text-[11px] font-medium leading-4 tracking-[0.16em] text-muted-foreground">
              {t("worldDeepeningQuestions")}
            </h3>
            <span className="text-[11.5px] tabular-nums text-muted-foreground">
              {answeredCount}/{questions.length}
            </span>
          </div>

          <div className="overflow-hidden rounded-2xl bg-muted/40">
            <div className="divide-y divide-border/40">
              {questions.map((question, index) => {
                const answered = Boolean(answerDrafts[question.id]?.trim() || question.answer?.trim());
                const integrated =
                  question.status === "integrated" &&
                  Boolean(readWorldAnswerIntegration(question.integratedSummary)) &&
                  (answerDrafts[question.id] === undefined ||
                    answerDrafts[question.id].trim() === question.answer?.trim());
                const selected = activeQuestion?.id === question.id;
                const statusLabel = integrated
                  ? t("worldDeepeningStatusIntegrated")
                  : answered
                    ? t("worldDeepeningStatusAnswered")
                    : t("worldDeepeningStatusPending");
                return (
                  <button
                    key={question.id}
                    type="button"
                    onClick={() => setActiveQuestionId(question.id)}
                    className={`flex w-full items-start gap-3 px-4 py-3 text-left transition-colors ${
                      selected ? "bg-background/70" : "active:bg-background/50"
                    }`}
                  >
                    <span className="mt-1 flex items-center gap-1.5 text-[11px] tabular-nums text-muted-foreground">
                      <MobileStatusDot tone={integrated ? "primary" : answered ? "warning" : "muted"} />
                      {index + 1}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 text-[13px] leading-[1.65] text-foreground">{question.question}</span>
                      <span className="mt-0.5 block text-[11.5px] text-muted-foreground">{statusLabel}</span>
                    </span>
                    <ChevronRight
                      className={`mt-1 h-4 w-4 shrink-0 text-muted-foreground/50 transition-transform ${selected ? "translate-x-0.5" : ""}`}
                      aria-hidden
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {activeQuestion ? (
            <section className="space-y-3 rounded-2xl bg-muted/40 p-4">
              <p className="text-[14px] font-medium leading-6 text-foreground">{activeQuestion.question}</p>
              <p className="text-[11.5px] leading-5 text-muted-foreground">{t("worldDeepeningHint")}</p>

              {integration ? (
                <div className="rounded-xl bg-primary/[0.07] p-3">
                  <p className="text-[12px] font-medium text-primary">{t("worldDeepeningIntegrated")}</p>
                  <p className="mt-1 text-[12.5px] leading-[1.7] text-foreground">{integration.summary}</p>
                </div>
              ) : activeQuestion.answer ? (
                <p className="text-[12px] text-muted-foreground">{t("worldDeepeningSavedHint")}</p>
              ) : null}

              {activeOptions.length > 0 ? (
                <div className="space-y-2">
                  <p className="text-[11.5px] text-muted-foreground">{t("worldDeepeningSuggestions")}</p>
                  <div className="flex flex-wrap gap-2">
                    {activeOptions.map((option) => (
                      <button
                        key={`${activeQuestion.id}-${option}`}
                        type="button"
                        onClick={() => setAnswerDrafts((prev) => ({ ...prev, [activeQuestion.id]: option }))}
                        className={`max-w-full rounded-xl px-3 py-2 text-left text-[12.5px] leading-5 transition-colors ${
                          (answerDrafts[activeQuestion.id] ?? activeQuestion.answer ?? "") === option
                            ? "bg-foreground text-background"
                            : "bg-background text-foreground active:bg-muted"
                        }`}
                      >
                        {option}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="rounded-xl bg-background/70 p-3 text-[11.5px] leading-5 text-muted-foreground">
                  {t("worldDeepeningWriteHint")}
                </p>
              )}

              <textarea
                value={answerDrafts[activeQuestion.id] ?? activeQuestion.answer ?? ""}
                onChange={(event) =>
                  setAnswerDrafts((prev) => ({ ...prev, [activeQuestion.id]: event.target.value }))
                }
                rows={4}
                placeholder={t("worldDeepeningPlaceholder")}
                className={MOBILE_TEXTAREA_CLASS}
              />
            </section>
          ) : null}

          {submitError ? (
            <p role="alert" className="rounded-xl bg-destructive/[0.06] px-3.5 py-2.5 text-[12.5px] text-destructive">
              {submitError}
            </p>
          ) : null}

          <div className="sticky bottom-0 z-30 -mx-4 border-t border-border/60 bg-background/95 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2.5 backdrop-blur-xl">
            <div className="mx-auto flex w-full max-w-[34rem] items-center gap-3 px-4">
              <span className="min-w-0 flex-1 truncate text-[12.5px] text-muted-foreground">
                {t("worldDeepeningAnswered", { count: answeredCount })}
              </span>
              <button
                type="button"
                onClick={() => void submit()}
                disabled={submitMutation.isPending || answeredCount === 0}
                className="h-10 shrink-0 rounded-xl bg-primary px-5 text-[13.5px] font-medium text-primary-foreground transition-opacity active:opacity-85 disabled:opacity-50"
              >
                {submitMutation.isPending ? t("worldDeepeningSubmitting") : t("worldDeepeningSubmit")}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
