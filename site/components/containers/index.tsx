import facts from "../../generated/venture-facts.json";
import { CallToAction } from "./call-to-action";
import { ForWhom } from "./for-whom";
import type { Container } from "naive-framework/src/roles/web-and-digital-interface-designer/layout.ts";
import type { ContainerProps, Words } from "./frame";
import { Hero } from "./hero";
import { HowItWorks } from "./how-it-works";
import { Problem } from "./problem";
import { Proof } from "./proof";

// The page's containers (EE-280), placed by the layout role's placeMessages and frozen in generated/venture-facts.json
// by scripts/venture-facts.mjs. A page is its containers in sitemap order, and a container holds only the approved
// messages in its slots, so no word on the page is loose. scripts/check-content.mjs fails a frozen container kind with
// no renderer here.
type Message = { text: string; destination?: { kind: string; value?: string } };
type Frozen = { messages?: Record<string, Message>; layout?: { pages: Record<string, Container[]>; chrome: Container[] } };
const frozen = facts as unknown as Frozen;
const messages = frozen.messages ?? {};
const layout = frozen.layout ?? { pages: {}, chrome: [] };

/** The renderer for each container kind a page uses. */
export const renderers: Record<string, (props: ContainerProps) => React.ReactNode> = { Hero, ForWhom, CallToAction, Problem, HowItWorks, Proof };

const href = (m: Message) => (m.destination && m.destination.kind !== "none" && m.destination.value ? (m.destination.kind === "email" ? `mailto:${m.destination.value}` : m.destination.value) : undefined);
const words = (slots: Record<string, string>): Record<string, Words> =>
  Object.fromEntries(Object.entries(slots).flatMap(([slot, id]) => (messages[id] ? [[slot, { text: messages[id].text, href: href(messages[id]) }]] : [])));

/** One page of the site: its frozen containers, each rendered by its kind's component. */
export function Page({ path }: { path: string }) {
  const containers = layout.pages[path] ?? [];
  return (
    <>
      {containers.map((c, i) => {
        const Render = renderers[c.kind];
        return Render ? <Render key={c.item} n={i} slots={words(c.slots)} /> : null;
      })}
    </>
  );
}

/** The words in one slot of a chrome container (Header, Footer), or null. */
export function chromeText(kind: string, slot: string): string | null {
  const id = layout.chrome.find((c) => c.kind === kind)?.slots[slot];
  return id && messages[id] ? messages[id].text : null;
}
