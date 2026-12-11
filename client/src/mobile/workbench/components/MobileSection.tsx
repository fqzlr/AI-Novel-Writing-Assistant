import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface MobileSectionProps {
  title: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  /** Tone-down variant for auxiliary groups such as language settings. */
  className?: string;
}

/**
 * Grouped list block. Grouping is carried by a muted surface and quiet
 * section labels — no borders, no nested cards.
 */
export function MobileSection({ title, description, action, children, className }: MobileSectionProps) {
  return (
    <section className={cn("space-y-2", className)}>
      <div className="flex items-baseline justify-between gap-3 px-1">
        <h2 className="text-[11px] font-medium leading-4 tracking-[0.16em] text-muted-foreground">{title}</h2>
        {action ? <div className="shrink-0 text-[13px] text-muted-foreground">{action}</div> : null}
      </div>
      {description ? <p className="px-1 text-[13px] leading-[1.6] text-muted-foreground">{description}</p> : null}
      <div className="overflow-hidden rounded-2xl bg-muted/45">
        <div className="divide-y divide-border/50">{children}</div>
      </div>
    </section>
  );
}
