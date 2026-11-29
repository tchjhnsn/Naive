import { Frame, Index, grid, type ContainerProps } from "./frame";

// Proof (layout band): what stands behind the claims, set apart on the inverted band in the display face.
export function Proof({ n, slots }: ContainerProps) {
  return (
    <section className="bg-band text-band-on">
      <Frame>
        <div className={`${grid} py-16 md:py-28`}>
          <Index n={n} className="col-span-4 pb-10 opacity-60 md:col-span-3 md:pb-0 md:pt-3" />
          <p className="col-span-4 m-0 max-w-[18ch] font-headline text-[clamp(2.75rem,6.5vw,6.5rem)] font-normal uppercase leading-[0.92] text-balance md:col-span-9 md:pl-10">
            {slots.point?.text}
          </p>
        </div>
      </Frame>
    </section>
  );
}
