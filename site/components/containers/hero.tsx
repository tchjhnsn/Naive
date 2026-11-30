import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { Frame, GridLines, Index, grid, type ContainerProps } from "./frame";

// Hero (layout display): what it is as the page's one h1, set as large as the grid allows over the visible grid, with
// who it is for (subhead) and the one next step (action) under it in the same section. The catalog's Hero gathers the
// who-for and next-step sections, so their words sit here and not in containers of their own.
export function Hero({ n, slots }: ContainerProps) {
  const { headline, subhead, action } = slots;
  return (
    <section className="relative overflow-hidden border-b border-rule">
      <GridLines />
      <Frame className="relative">
        <div className={grid}>
          <Index n={n} className="col-span-4 pt-6 text-muted md:col-span-12" />
          <h1 className="col-span-4 m-0 pt-16 pb-12 font-headline text-[clamp(4rem,19.5vw,22rem)] font-normal uppercase leading-[0.82] tracking-[-0.01em] text-fg md:col-span-12 md:pt-28 md:pb-16">
            {headline?.text}
          </h1>
          {subhead || action?.href ? (
            <div className="col-span-4 grid grid-cols-subgrid items-end gap-y-8 border-t border-rule pt-8 pb-16 md:col-span-12 md:pb-24">
              {subhead ? (
                <p className="col-span-4 m-0 max-w-[22ch] text-[clamp(1.75rem,3.6vw,3.25rem)] font-semibold leading-[1.05] tracking-[-0.03em] text-fg text-balance md:col-span-8">
                  {subhead.text}
                </p>
              ) : null}
              {action?.href ? (
                <div className="col-span-4 flex md:col-span-4 md:justify-end">
                  <Link href={action.href} className={buttonVariants({ size: "lg" })}>
                    {action.text}
                    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8">
                      <path d="M4 10h12M11 5l5 5-5 5" />
                    </svg>
                  </Link>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      </Frame>
    </section>
  );
}
