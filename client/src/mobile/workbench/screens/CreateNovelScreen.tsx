import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createNovel } from "@/api/novel";
import { filterGenreTreeForLanguage, flattenGenreTreeOptions, getGenreTree } from "@/api/genre";
import { filterStoryModeTreeForLanguage, flattenStoryModeTreeOptions, getStoryModeTree } from "@/api/storyMode";
import { queryKeys } from "@/api/queryKeys";
import { getNovelWorkspaceHref } from "@/lib/novelRoutes";
import { createUiMessageError, getLocale, useTranslation } from "@/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  buildNovelCreatePayload,
  createDefaultNovelBasicFormState,
  patchNovelBasicForm,
} from "@/pages/novels/novelBasicInfo.shared";
import { MobileScreen } from "../components/MobileScreen";

const FIELD_CLASS_NAME = "h-11 w-full rounded-md border border-input bg-background px-3 text-base text-foreground";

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

  return (
    <MobileScreen title={t("createTitle")} description={t("createDescription")}>
      <label className="block space-y-1.5">
        <span className="text-sm font-medium text-foreground">{t("fieldTitle")}</span>
        <Input
          value={form.title}
          onChange={(event) => update({ title: event.target.value })}
          placeholder={t("fieldTitlePlaceholder")}
          className="h-11 text-base"
          maxLength={120}
        />
      </label>

      <label className="block space-y-1.5">
        <span className="text-sm font-medium text-foreground">{t("fieldIdea")}</span>
        <textarea
          value={form.description}
          onChange={(event) => update({ description: event.target.value })}
          placeholder={t("fieldIdeaPlaceholder")}
          rows={3}
          className="w-full rounded-md border border-input bg-background px-3 py-2.5 text-base leading-7 text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      </label>

      <label className="block space-y-1.5">
        <span className="text-sm font-medium text-foreground">{t("fieldGenre")}</span>
        <select
          value={form.genreId}
          onChange={(event) => update({ genreId: event.target.value })}
          className={FIELD_CLASS_NAME}
        >
          <option value="">{t("fieldGenreEmpty")}</option>
          {genreOptions.map((option) => (
            <option key={option.id} value={option.id}>{option.label}</option>
          ))}
        </select>
      </label>

      <label className="block space-y-1.5">
        <span className="text-sm font-medium text-foreground">{t("fieldStoryMode")}</span>
        <select
          value={form.primaryStoryModeId}
          onChange={(event) => update({ primaryStoryModeId: event.target.value })}
          className={FIELD_CLASS_NAME}
        >
          <option value="">{t("fieldStoryModeEmpty")}</option>
          {storyModeOptions.map((option) => (
            <option key={option.id} value={option.id}>{option.label}</option>
          ))}
        </select>
      </label>

      <div className="grid grid-cols-2 gap-3">
        <label className="block space-y-1.5">
          <span className="text-sm font-medium text-foreground">{t("fieldTargetChapters")}</span>
          <Input
            type="number"
            inputMode="numeric"
            min={1}
            max={2000}
            value={form.estimatedChapterCount}
            onChange={(event) => update({ estimatedChapterCount: Number(event.target.value) || 1 })}
            className="h-11 text-base"
          />
        </label>
        <label className="block space-y-1.5">
          <span className="text-sm font-medium text-foreground">{t("fieldChapterLength")}</span>
          <Input
            type="number"
            inputMode="numeric"
            min={300}
            max={20000}
            step={100}
            value={form.defaultChapterLength}
            onChange={(event) => update({ defaultChapterLength: Number(event.target.value) || 300 })}
            className="h-11 text-base"
          />
        </label>
      </div>

      {mutation.isError ? (
        <p role="alert" className="text-sm text-destructive">
          {mutation.error instanceof Error ? mutation.error.message : t("createFailed")}
        </p>
      ) : null}

      <Button
        type="button"
        className="h-12 w-full text-base"
        disabled={mutation.isPending || !form.title.trim()}
        onClick={() => mutation.mutate()}
      >
        {mutation.isPending ? t("creating") : t("submitCreate")}
      </Button>
    </MobileScreen>
  );
}
