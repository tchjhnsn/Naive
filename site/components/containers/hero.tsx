import { Frame, GridLines, Index, grid, type ContainerProps } from "./frame";

// Hero (layout display): the page's one h1, set as large as the grid allows, over the visible grid.
export function Hero({ n, slots }: ContainerProps) {
  return (
    <section className="relative overflow-hidden border-b border-rule">
      <GridLines />
      <Frame className="relative">
        <div className={grid}>
          <Index n={n} className="col-span-4 pt-6 text-muted md:col-span-12" />
          <h1 className="col-span-4 m-0 py-16 font-headline text-[clamp(4rem,19.5vw,22rem)] font-normal uppercase leading-[0.82] tracking-[-0.01em] text-fg md:col-span-12 md:py-28">
            {slots.headline?.text}
          </h1>
          {slots.subhead ? <p className="col-span-4 m-0 pb-16 text-xl text-muted md:col-span-6 md:col-start-7">{slots.subhead.text}</p> : null}
        </div>
      </Frame>
    </section>
  );
}
