import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { MobileHeader } from "./MobileHeader";

interface MobileScreenProps {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  headerExtra?: ReactNode;
  className?: string;
}

export function MobileScreen({
  eyebrow,
  title,
  description,
  action,
  children,
  footer,
  headerExtra,
  className,
}: MobileScreenProps) {
  return (
    <div className={cn("mx-auto w-full max-w-[34rem] pb-8", className)}>
      <MobileHeader eyebrow={eyebrow} title={title} description={description} action={action}>
        {headerExtra}
      </MobileHeader>
      <div className="mt-5 space-y-7 px-5">{children}</div>
      {footer ? <div className="mt-7 px-5">{footer}</div> : null}
    </div>
  );
}
