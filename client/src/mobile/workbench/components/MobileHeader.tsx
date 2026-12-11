import type { ReactNode } from "react";

interface MobileHeaderProps {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: ReactNode;
  children?: ReactNode;
}

/**
 * Page-level header. The title is the anchor of every screen: one strong
 * type step, one quiet meta line, one optional action. Nothing else.
 */
export function MobileHeader({ eyebrow, title, description, action, children }: MobileHeaderProps) {
  return (
    <header className="px-5 pt-2">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          {eyebrow ? (
            <p className="text-[11px] font-medium leading-4 tracking-[0.16em] text-muted-foreground">{eyebrow}</p>
          ) : null}
          <h1 className="mt-1 text-[27px] font-semibold leading-[1.2] tracking-[-0.02em] text-foreground">{title}</h1>
          {description ? (
            <p className="mt-1.5 text-[13px] leading-[1.6] text-muted-foreground">{description}</p>
          ) : null}
        </div>
        {action ? <div className="shrink-0 pt-4">{action}</div> : null}
      </div>
      {children ? <div className="mt-4">{children}</div> : null}
    </header>
  );
}
