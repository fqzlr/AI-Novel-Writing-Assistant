import { cn } from "@/lib/utils";

interface MobileSkeletonProps {
  rows?: number;
  className?: string;
}

/** Quiet placeholder that keeps the layout steady while data arrives. */
export function MobileSkeleton({ rows = 3, className }: MobileSkeletonProps) {
  return (
    <div role="status" aria-live="polite" className={cn("space-y-3", className)}>
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="flex animate-pulse items-center gap-3 rounded-2xl bg-muted/45 px-4 py-4">
          <div className="h-14 w-11 shrink-0 rounded-md bg-muted" />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="h-3.5 w-2/3 rounded-full bg-muted" />
            <div className="h-2.5 w-1/3 rounded-full bg-muted/80" />
            <div className="h-1.5 w-full rounded-full bg-muted/80" />
          </div>
        </div>
      ))}
    </div>
  );
}
