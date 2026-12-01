import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { Frame, Index, grid, type ContainerProps } from "./frame";

// CallToAction (layout band): the one thing a convinced reader does next, as a button on the inverted band.
export function CallToAction({ n, slots }: ContainerProps) {
  const action = slots.action;
  return (
    <section className="bg-band text-band-on">
      <Frame>
        <div className={`${grid} items-center py-12 md:py-20`}>
          <Index n={n} className="col-span-4 pb-8 opacity-60 md:col-span-3 md:pb-0" />
          <div className="col-span-4 flex md:col-span-9 md:pl-10">
            {action?.href ? (
              <Link href={action.href} className={buttonVariants({ variant: "inverse", size: "lg" })}>
                {action.text}
                <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="M4 10h12M11 5l5 5-5 5" />
                </svg>
              </Link>
            ) : null}
          </div>
        </div>
      </Frame>
    </section>
  );
}
