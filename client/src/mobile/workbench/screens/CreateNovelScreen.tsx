import { useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Minus, Plus, Sparkles } from "lucide-react";
import { createNovel } from "@/api/novel";
import { filterGenreTreeForLanguage, flattenGenreTreeOptions, getGenreTree } from "@/api/genre";
import { filterStoryModeTreeForLanguage, flattenStoryModeTreeOptions, getStoryModeTree } from "@/api/storyMode";
import { queryKeys } from "@/api/queryKeys";
import { getNovelWorkspaceHref } from "@/lib/novelRoutes";
import { createUiMessageError, formatNumber, getLocale, useTranslation } from "@/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  buildNovelCreatePayload,
  createDefaultNovelBasicFormState,
  patchNovelBasicForm,
} from "@/pages/novels/novelBasicInfo.shared";
import { MobileScreen } from "../components/MobileScreen";
import { cn } from "@/lib/utils";

const CHAPTER_PRESETS = [30, 60, 120];
const LENGTH_PRESETS = [2000, 3000, 4000];

function FieldLabel({ children }: { children: ReactNode }) {
  return <span className="mb-1.5 block text-[12.5px] font-medium text-muted-foreground">{children}</span>;
}

function Stepper({
  value,
  min,
  max,
  step,
  unit,
  ariaLabel,
  decreaseLabel,
  increaseLabel,
  onChange,
}: {
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  ariaLabel: string;
  decreaseLabel: string;
  increaseLabel: string;
  onChange: (value: number) => void;
}) {
  const clamp = (next: number) => Math.min(max, Math.max(min, next));
  return (
    <div className="flex items-center gap-1 rounded-xl bg-muted/60 p-1">
      <button
        type="button"
        aria-label={decreaseLabel}
        onClick={() => onChange(clamp(value - step))}
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-foreground/70 transition-colors active:bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Minus className="h-4 w-4" aria-hidden />
      </button>
      <div className="flex flex-1 items-baseline justify-center gap-1">
        <input
          aria-label={ariaLabel}
          inputMode="numeric"
          value={value}
          onChange={(event) => {
            const next = Number(event.target.value.replace(/\D/g, ""));
            onChange(Number.isFinite(next) && next > 0 ? clamp(next) : min);
          }}
          onBlur={(event) => {
            if (!event.target.value.trim()) {
              onChange(min);
            }
          }}
          className="w-[68px] bg-transparent text-right text-[17px] font-medium tabular-nums text-foreground focus:outline-none"
        />
        <span className="shrink-0 text-[11px] text-muted-foreground">{unit}</span>
      </div>
      <button
        type="button"
        aria-label={increaseLabel}
        onClick={() => onChange(clamp(value + step))}
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-foreground/70 transition-colors active:bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Plus className="h-4 w-4" aria-hidden />
      </button>
    </div>
  );
}

function SelectField({
  value,
  onChange,
  emptyLabel,
  options,
  ariaLabel,
}: {
  value: string;
  onChange: (value: string) => void;
  emptyLabel: string;
  options: Array<{ id: string; label: string }>;
  ariaLabel: string;
}) {
  return (
    <div className="relative">
      <select
        aria-label={ariaLabel}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-11 w-full appearance-none rounded-xl border border-transparent bg-muted/60 pl-3.5 pr-10 text-[16px] text-foreground outline-none transition-colors focus-visible:border-input focus-visible:bg-background focus-visible:ring-2 focus-visible:ring-ring"
      >
        <option value="">{emptyLabel}</option>
        {options.map((option) => (
          <option key={option.id} value={option.id}>{option.label}</option>
        ))}
      </select>
      <ChevronDown
        className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden
      />
    </div>
  );
}

export function CreateNovelScreen() {
  const { t } = useTranslation("mobile");
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [form, setForm] = useState(() => createDefaultNovelBasicFormState(getLocale()));

  const genreQuery = useQuery({ queryKey: queryKeys.genres.all, queryFn: getGenreTree });
  const storyModeQuery = useQuery({ queryKey: queryKeys.storyModes.all, queryFn: getStoryModeTree });
  const genreOptions = flattenGenreTreeOptions(
    filterGenreTreeForLanguage(genreQuery.data?.data ?? [], form.writingLanguage, [form.genreId]),
  );
  const storyModeOptions = flattenStoryModeTreeOptions(
    filterStoryModeTreeForLanguage(
      storyModeQuery.data?.data ?? [],
      form.writingLanguage,
      [form.primaryStoryModeId, form.secondaryStoryModeId],
    ),
  );

  const mutation = useMutation({
    mutationFn: () => {
      if (!form.title.trim()) {
        throw createUiMessageError({ key: "mobile:titleRequired" });
      }
      return createNovel(buildNovelCreatePayload(form));
    },
    onSuccess: (response) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.novels.all });
      const novel = response.data;
      if (novel?.id) {
        navigate(getNovelWorkspaceHref(novel), { replace: true });
      }
    },
  });

  const update = (patch: Partial<typeof form>) => {
    setForm((previous) => patchNovelBasicForm(previous, patch));
  };

  const estimatedWords = formatNumber(form.estimatedChapterCount * form.defaultChapterLength);

  return (
    <div className="flex min-h-dvh flex-col">
      <div className="flex-1 pb-[5.5rem]">
        <MobileScreen
          eyebrow={t("eyebrowCreate")}
          title={t("createTitle")}
          description={t("createDescription")}
        >
          <div className="space-y-4">
            <label className="block">
              <FieldLabel>{t("fieldTitle")}</FieldLabel>
              <Input
                value={form.title}
                onChange={(event) => update({ title: event.target.value })}
                placeholder={t("fieldTitlePlaceholder")}
                className="h-12 rounded-xl border-transparent bg-muted/60 px-3.5 text-[17px] font-medium focus-visible:border-input focus-visible:bg-background"
                maxLength={120}
              />
            </label>

            <label className="block">
              <FieldLabel>{t("fieldIdea")}</FieldLabel>
              <textarea
                value={form.description}
                onChange={(event) => update({ description: event.target.value })}
                placeholder={t("fieldIdeaPlaceholder")}
                rows={3}
                className="w-full resize-none rounded-xl border border-transparent bg-muted/60 px-3.5 py-3 text-[16px] leading-[1.7] text-foreground outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-input focus-visible:bg-background focus-visible:ring-2 focus-visible:ring-ring"
              />
            </label>
          </div>

          <div className="space-y-4">
            <div>
              <FieldLabel>{t("fieldGenre")}</FieldLabel>
              <SelectField
                ariaLabel={t("fieldGenre")}
                value={form.genreId}
                onChange={(value) => update({ genreId: value })}
                emptyLabel={t("fieldGenreEmpty")}
                options={genreOptions}
              />
            </div>
            <div>
              <FieldLabel>{t("fieldStoryMode")}</FieldLabel>
              <SelectField
                ariaLabel={t("fieldStoryMode")}
                value={form.primaryStoryModeId}
                onChange={(value) => update({ primaryStoryModeId: value })}
                emptyLabel={t("fieldStoryModeEmpty")}
                options={storyModeOptions}
              />
            </div>
          </div>

          <div className="space-y-3.5">
            <div>
              <FieldLabel>{t("fieldTargetChapters")}</FieldLabel>
              <Stepper
                value={form.estimatedChapterCount}
                min={1}
                max={2000}
                step={10}
                unit={t("unitChapter")}
                ariaLabel={t("fieldTargetChapters")}
                decreaseLabel={t("decreaseValue")}
                increaseLabel={t("increaseValue")}
                onChange={(value) => update({ estimatedChapterCount: value })}
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {CHAPTER_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    aria-pressed={form.estimatedChapterCount === preset}
                    onClick={() => update({ estimatedChapterCount: preset })}
                    className={cn(
                      "h-7 rounded-full px-3 text-[12px] transition-colors",
                      form.estimatedChapterCount === preset
                        ? "bg-foreground/[0.08] text-foreground"
                        : "bg-muted/50 text-muted-foreground active:bg-muted",
                    )}
                  >
                    {t("presetChapters", { count: preset })}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <FieldLabel>{t("fieldChapterLength")}</FieldLabel>
              <Stepper
                value={form.defaultChapterLength}
                min={300}
                max={20000}
                step={500}
                unit={t("unitWord")}
                ariaLabel={t("fieldChapterLength")}
                decreaseLabel={t("decreaseValue")}
                increaseLabel={t("increaseValue")}
                onChange={(value) => update({ defaultChapterLength: value })}
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {LENGTH_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    aria-pressed={form.defaultChapterLength === preset}
                    onClick={() => update({ defaultChapterLength: preset })}
                    className={cn(
                      "h-7 rounded-full px-3 text-[12px] transition-colors",
                      form.defaultChapterLength === preset
                        ? "bg-foreground/[0.08] text-foreground"
                        : "bg-muted/50 text-muted-foreground active:bg-muted",
                    )}
                  >
                    {t("presetLength", { count: preset })}
                  </button>
                ))}
              </div>
            </div>

            <p className="flex items-center gap-1.5 rounded-xl bg-muted/45 px-3.5 py-3 text-[12.5px] leading-5 text-muted-foreground">
              <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden />
              {t("estimateWords", { words: estimatedWords })}
            </p>
          </div>

          {mutation.isError ? (
            <p role="alert" className="rounded-xl bg-destructive/5 px-3.5 py-3 text-[12.5px] text-destructive">
              {mutation.error instanceof Error ? mutation.error.message : t("createFailed")}
            </p>
          ) : null}
        </MobileScreen>
      </div>

      <div className="sticky bottom-0 z-40 border-t border-border/60 bg-background/95 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-xl">
        <div className="mx-auto w-full max-w-[34rem] px-5 pt-2.5">
          <Button
            type="button"
            className="h-12 w-full rounded-xl text-[15px]"
            disabled={mutation.isPending}
            onClick={() => mutation.mutate()}
          >
            {mutation.isPending ? t("creating") : t("submitCreate")}
          </Button>
        </div>
      </div>
    </div>
  );
}
