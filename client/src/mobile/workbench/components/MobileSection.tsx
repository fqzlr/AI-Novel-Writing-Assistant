import type { ReactNode } from "react";

interface MobileSectionProps {
  title: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
}

export function MobileSection({ title, description, action, children }: MobileSectionProps) {
  return (
    <section className="space-y-1.5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-medium text-foreground">{title}</h2>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
      {description ? <p className="text-sm leading-6 text-muted-foreground">{description}</p> : null}
      <div className="divide-y divide-border/60">{children}</div>
    </section>
  );
}
