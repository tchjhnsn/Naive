import { cn } from "@/lib/utils";

// The page grid every container sits on: one width, one gutter, twelve columns from a tablet up and four on a phone.
export function Frame({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cn("mx-auto box-border w-full max-w-[90rem] px-6", className)}>{children}</div>;
}

export const grid = "grid grid-cols-4 gap-x-4 sm:gap-x-6 md:grid-cols-12";

// The grid's columns drawn as hairlines behind a container, so the grid the words sit on is visible.
export function GridLines({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0">
      <Frame className={cn(grid, "h-full")}>
        {Array.from({ length: 12 }, (_, i) => (
          <span key={i} className={cn("h-full border-l border-rule", i === 11 && "border-r", i >= 4 && "hidden md:block", i === 3 && "border-r md:border-r-0", className)} />
        ))}
      </Frame>
    </div>
  );
}

// A container's place on the page, as a decorative two-digit index. It is not a word, so screen readers skip it.
export function Index({ n, className }: { n: number; className?: string }) {
  return (
    <span aria-hidden="true" className={cn("flex items-center gap-3 self-start font-label text-xs tracking-[0.2em] tabular-nums", className)}>
      <span className="inline-block size-2 bg-current" />
      {String(n).padStart(2, "0")}
    </span>
  );
}

/** One slot's words, from an approved marketing-message record, and where it leads when it is a link. */
export type Words = { text: string; href?: string };
/** What every container component receives: its place on the page and its filled slots. */
export type ContainerProps = { n: number; slots: Record<string, Words> };
