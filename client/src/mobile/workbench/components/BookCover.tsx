import { cn } from "@/lib/utils";

interface BookCoverProps {
  title: string;
  coverUrl?: string | null;
  className?: string;
}

/**
 * Shelf cover. Real artwork when the book has one; otherwise a quiet
 * typographic plate built from the title's first character.
 */
export function BookCover({ title, coverUrl, className }: BookCoverProps) {
  const initial = Array.from(title.trim())[0] ?? "书";

  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative block h-[58px] w-[42px] shrink-0 overflow-hidden rounded-[5px] bg-muted ring-1 ring-inset ring-foreground/[0.07]",
        className,
      )}
    >
      {coverUrl ? (
        <img src={coverUrl} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
      ) : (
        <span className="flex h-full w-full items-center justify-center pl-[3px] text-[16px] font-medium text-foreground/50">
          {initial}
        </span>
      )}
      <span className="pointer-events-none absolute inset-y-0 left-0 w-[3px] bg-foreground/[0.06]" />
    </span>
  );
}
