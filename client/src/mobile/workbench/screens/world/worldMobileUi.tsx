import type { ReactNode } from "react";
import { ChevronLeft } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Mobile-only shorthands for the world editor. Form controls carry the border;
 * everything else groups with muted surfaces so the small screen keeps a flat
 * hierarchy.
 */
export const MOBILE_INPUT_CLASS =
  "h-11 w-full rounded-xl border border-transparent bg-background/70 px-3.5 text-[16px] text-foreground outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-input focus-visible:bg-background focus-visible:ring-2 focus-visible:ring-ring";

export const MOBILE_TEXTAREA_CLASS =
  "w-full resize-none rounded-xl border border-transparent bg-background/70 px-3.5 py-3 text-[15px] leading-[1.7] text-foreground outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-input focus-visible:bg-background focus-visible:ring-2 focus-visible:ring-ring";

export function MobileField({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[12.5px] font-medium text-muted-foreground">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-[11.5px] leading-4 text-muted-foreground/80">{hint}</span> : null}
    </label>
  );
}

/** Drill-down header used inside a workspace section. */
export function MobileSubHeader({
  title,
  description,
  onBack,
  backLabel,
  action,
}: {
  title: string;
  description?: string;
  onBack: () => void;
  backLabel: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex items-start gap-2">
      <button
        type="button"
        onClick={onBack}
        aria-label={backLabel}
        className="-ml-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors active:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ChevronLeft className="h-5 w-5" aria-hidden />
      </button>
      <div className="min-w-0 flex-1">
        <h2 className="text-[17px] font-semibold leading-6 text-foreground">{title}</h2>
        {description ? (
          <p className="mt-0.5 text-[12.5px] leading-5 text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {action ? <div className="shrink-0 pt-0.5">{action}</div> : null}
    </div>
  );
}

/** Sticky bottom action bar for unsaved edits. */
export function MobileSaveBar({
  label,
  actionLabel,
  pending,
  pendingLabel,
  onSave,
}: {
  label: string;
  actionLabel: string;
  pending: boolean;
  pendingLabel: string;
  onSave: () => void;
}) {
  return (
    <div className="sticky bottom-0 z-30 -mx-4 mt-6 border-t border-border/60 bg-background/95 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2.5 backdrop-blur-xl">
      <div className="mx-auto flex w-full max-w-[34rem] items-center gap-3 px-4">
        <span className="min-w-0 flex-1 truncate text-[12.5px] text-muted-foreground">{label}</span>
        <button
          type="button"
          onClick={onSave}
          disabled={pending}
          className="h-10 shrink-0 rounded-xl bg-primary px-5 text-[14px] font-medium text-primary-foreground transition-opacity active:opacity-85 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {pending ? pendingLabel : actionLabel}
        </button>
      </div>
    </div>
  );
}

export function MobileChoiceChip({
  active,
  children,
  onClick,
}: {
  active: boolean;
  children: ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "h-8 shrink-0 whitespace-nowrap rounded-full px-3.5 text-[12.5px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        active ? "bg-foreground text-background" : "bg-muted/55 text-muted-foreground active:bg-muted",
      )}
    >
      {children}
    </button>
  );
}

export function MobileChoiceRow({ children }: { children: ReactNode }) {
  return (
    <div className="mobile-no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-0.5">{children}</div>
  );
}

/** Quiet grouped block: label above, muted surface below. */
export function MobileBlock({
  label,
  description,
  children,
  action,
}: {
  label: string;
  description?: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <section className="space-y-2">
      <div className="flex items-baseline justify-between gap-3 px-1">
        <h3 className="text-[11px] font-medium leading-4 tracking-[0.16em] text-muted-foreground">{label}</h3>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
      {description ? (
        <p className="px-1 text-[12.5px] leading-5 text-muted-foreground">{description}</p>
      ) : null}
      <div className="rounded-2xl bg-muted/40 p-4">{children}</div>
    </section>
  );
}

export function MobileStatusDot({ tone = "muted" }: { tone?: "muted" | "primary" | "warning" | "danger" }) {
  return (
    <span
      aria-hidden
      className={cn(
        "h-1.5 w-1.5 shrink-0 rounded-full",
        tone === "primary" && "bg-primary",
        tone === "warning" && "bg-amber-500",
        tone === "danger" && "bg-destructive",
        tone === "muted" && "bg-muted-foreground/40",
      )}
    />
  );
}

export function compactText(value: string | null | undefined, fallback: string, limit: number): string {
  const text = value?.replace(/\s+/g, " ").trim();
  if (!text) {
    return fallback;
  }
  return text.length > limit ? `${text.slice(0, limit)}...` : text;
}

export function listPreview(
  items: Array<string | null | undefined>,
  fallback: string,
  limit = 3,
): string[] {
  const visible = items
    .map((item) => compactText(item, "", 90))
    .filter(Boolean)
    .slice(0, limit);
  return visible.length > 0 ? visible : [fallback];
}
