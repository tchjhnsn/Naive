import { Frame, Index, grid, type ContainerProps } from "./frame";

// HowItWorks (layout split): how it works, set as reading text in the wide column at a comfortable measure.
export function HowItWorks({ n, slots }: ContainerProps) {
  return (
    <section className="border-b border-rule">
      <Frame>
        <div className={grid}>
          <Index n={n} className="col-span-4 pt-8 text-muted md:col-span-3 md:py-24" />
          <div className="col-span-4 py-10 md:col-span-9 md:border-l md:border-rule md:py-24 md:pl-10">
            {slots.lead ? <h2 className="m-0 mb-6 text-sm font-semibold text-muted">{slots.lead.text}</h2> : null}
            <p className="m-0 max-w-[40ch] text-[clamp(1.25rem,2vw,1.75rem)] leading-[1.5] text-fg">{slots.body?.text}</p>
          </div>
        </div>
      </Frame>
    </section>
  );
}
