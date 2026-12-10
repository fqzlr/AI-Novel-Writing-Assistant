import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";

interface MobileRowProps {
  title: string;
  description?: string;
  value?: string;
  leading?: ReactNode;
  to?: string;
  onClick?: () => void;
  disabled?: boolean;
  ariaLabel?: string;
}

const ROW_CLASS_NAME =
  "flex min-h-11 w-full items-center gap-3 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

export function MobileRow({
  title,
  description,
  value,
  leading,
  to,
  onClick,
  disabled = false,
  ariaLabel,
}: MobileRowProps) {
  const content = (
    <>
      {leading ? <span className="shrink-0 text-muted-foreground">{leading}</span> : null}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-base text-foreground">{title}</span>
        {description ? (
          <span className="mt-0.5 block text-sm leading-5 text-muted-foreground">{description}</span>
        ) : null}
      </span>
      {value ? <span className="shrink-0 text-sm text-muted-foreground">{value}</span> : null}
      {to || onClick ? <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/70" /> : null}
    </>
  );

  if (to && !disabled) {
    return (
      <Link to={to} aria-label={ariaLabel} className={ROW_CLASS_NAME}>
        {content}
      </Link>
    );
  }

  if (onClick && !disabled) {
    return (
      <button type="button" aria-label={ariaLabel} onClick={onClick} className={ROW_CLASS_NAME}>
        {content}
      </button>
    );
  }

  return (
    <div aria-label={ariaLabel} className={cn(ROW_CLASS_NAME, "opacity-50")}>
      {content}
    </div>
  );
}
