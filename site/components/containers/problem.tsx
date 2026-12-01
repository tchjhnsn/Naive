import { Frame, Index, grid, type ContainerProps } from "./frame";

// Problem (layout split): the problem it solves, as a strong statement in the wide column.
export function Problem({ n, slots }: ContainerProps) {
  return (
    <section className="border-b border-rule">
      <Frame>
        <div className={grid}>
          <Index n={n} className="col-span-4 pt-8 text-muted md:col-span-3 md:py-24" />
          <div className="col-span-4 py-10 md:col-span-9 md:border-l md:border-rule md:py-24 md:pl-10">
            {slots.lead ? <h2 className="m-0 mb-6 text-sm font-semibold text-muted">{slots.lead.text}</h2> : null}
            <p className="m-0 max-w-[24ch] text-[clamp(1.75rem,3.6vw,3.25rem)] font-medium leading-[1.12] tracking-[-0.025em] text-fg text-balance">
              {slots.statement?.text}
            </p>
          </div>
        </div>
      </Frame>
    </section>
  );
}
