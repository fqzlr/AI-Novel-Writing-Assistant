import type { ReactNode } from "react";

interface MobileEmptyProps {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}

export function MobileEmpty({ icon, title, description, action }: MobileEmptyProps) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      {icon ? (
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-muted/60 text-muted-foreground [&_svg]:h-6 [&_svg]:w-6">
          {icon}
        </span>
      ) : null}
      <p className="mt-4 text-[15px] font-medium leading-6 text-foreground">{title}</p>
      {description ? (
        <p className="mt-1 max-w-[16rem] text-[13px] leading-[1.7] text-muted-foreground">{description}</p>
      ) : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}
