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
  "group flex min-h-[52px] w-full items-center gap-3 px-4 py-2.5 text-left transition-colors duration-150 active:bg-background/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";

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
      {leading ? (
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-background text-foreground/70 [&_svg]:h-[17px] [&_svg]:w-[17px]">
          {leading}
        </span>
      ) : null}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] leading-6 text-foreground">{title}</span>
        {description ? (
          <span className="mt-0.5 block text-[12.5px] leading-5 text-muted-foreground">{description}</span>
        ) : null}
      </span>
      {value ? <span className="shrink-0 text-[13px] text-muted-foreground">{value}</span> : null}
      {to || onClick ? (
        <ChevronRight
          className={cn(
            "h-4 w-4 shrink-0 text-muted-foreground/50 transition-transform duration-150 group-active:translate-x-0.5",
            disabled && "opacity-0",
          )}
          aria-hidden
        />
      ) : null}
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
    <div aria-label={ariaLabel} className={cn(ROW_CLASS_NAME, "opacity-45")}>
      {content}
    </div>
  );
}
