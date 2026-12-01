import { Frame, Index, grid, type ContainerProps } from "./frame";

// ForWhom (layout split): who it is for and what they get, as one statement in the wide column.
export function ForWhom({ n, slots }: ContainerProps) {
  return (
    <section className="border-b border-rule">
      <Frame>
        <div className={grid}>
          <Index n={n} className="col-span-4 pt-8 text-muted md:col-span-3 md:py-24" />
          <div className="col-span-4 py-10 md:col-span-9 md:border-l md:border-rule md:py-24 md:pl-10">
            <h2 className="m-0 max-w-[20ch] text-[clamp(2.25rem,5vw,4.75rem)] font-semibold leading-[1.02] tracking-[-0.035em] text-fg text-balance">
              {slots.statement?.text}
            </h2>
            {slots.detail ? <p className="mt-8 max-w-[44ch] text-xl text-muted">{slots.detail.text}</p> : null}
          </div>
        </div>
      </Frame>
    </section>
  );
}
