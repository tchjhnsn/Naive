// The layout role's proof code (EE-275): pure checks that every word on a page sits in a named container, never loose.
// The catalog is containers.json beside this file (container-catalog.schema.json). Three proofs, each a pure function:
//
//   catalogProblems  the catalog against the marketing matrix: every component and chrome item has a kind, every
//                    section's message kind fits a slot of its kind, a slot is never ambiguous, one slot is the h1
//   placeMessages    a business's approved messages placed into containers, page by page in sitemap order, with every
//                    word that has no container, every slot filled twice and every required slot left empty
//   sourceProblems   one container's source: no forbidden framework, no stylesheet, no raw colour, no colour function,
//                    no palette colour, no inline style and no <style>
//
// role.ts runs the first two as the role's program (naive role check web-and-digital-interface-designer), and the
// site's content check runs placeMessages and sourceProblems over the home page. Imports nothing but core and types.

import { elementId } from "../../core/message-element.ts";
import type { ContainerCatalog, MarketingMessage, MarketingSitemap } from "../../records/types/records.d.ts";

export type Kind = ContainerCatalog["kinds"][number];
export type Slot = Kind["slots"][number];
/** As much of the marketing matrix as layout reads. The matrix has no schema of its own (site/presence.ts types it). */
export type Matrix = {
  items: Record<string, { component?: string }>;
  copy: { kinds: Record<string, string>; chrome: { item: string; kind: string }[] };
};
/** One page of the sitemap, as much as layout reads. */
export type Page = Pick<MarketingSitemap["pages"][number], "path"> & { sections: Pick<MarketingSitemap["pages"][number]["sections"][number], "item" | "component">[] };
/** One message element, as much as layout reads. */
export type Message = Pick<MarketingMessage, "id" | "kind" | "page" | "item" | "destination">;
/** One container on a page: the section (or chrome landmark) it fills, its kind, and the message id in each filled slot. */
export type Container = { item: string; kind: string; slots: Record<string, string> };
export type PageLayout = { path: string; containers: Container[] };
export type ProblemCode = "unplaced" | "no-kind" | "kind-refused" | "filled-twice" | "required-empty" | "leads-nowhere" | "two-h1";
export type Problem = { code: ProblemCode; message: string; page?: string; item?: string; id?: string };
export type Placement = { pages: PageLayout[]; chrome: Container[]; problems: Problem[] };

/** The message kinds that carry a destination, so only they may fill a slot that renders as a link. */
export const LEADS: readonly string[] = ["cta-primary", "cta-secondary", "contact"];

const duplicates = (xs: readonly string[]): string[] => [...new Set(xs.filter((x, i) => xs.indexOf(x) !== i))];

/**
 * What is wrong with a catalog, against the marketing matrix and the message kinds the schema names. Empty when it holds:
 * every matrix component and chrome item has a kind, every slot takes only real kinds, a slot is never ambiguous (two
 * slots of one kind taking the same message kind), a link slot takes only kinds that lead somewhere, each section's
 * message kind fits a slot of its kind, and exactly one slot in the catalog renders the page's h1.
 */
export function catalogProblems(catalog: ContainerCatalog, matrix: Matrix, messageKinds: readonly string[]): string[] {
  const out: string[] = [];
  const kinds = new Map(catalog.kinds.map((k) => [k.id, k]));
  for (const id of duplicates(catalog.kinds.map((k) => k.id))) out.push(`kind ${id} is listed twice`);
  const fits = (k: Kind, kind: string) => k.slots.some((s) => s.kinds.includes(kind as Slot["kinds"][number]));
  for (const [item, it] of Object.entries(matrix.items)) {
    const k = it.component ? kinds.get(it.component) : undefined;
    if (!it.component) { out.push(`matrix item ${item} names no component`); continue; }
    if (!k) { out.push(`matrix item ${item} names component ${it.component}, which the catalog has no kind for`); continue; }
    const kind = matrix.copy.kinds[item];
    if (kind && !fits(k, kind)) out.push(`matrix item ${item} is written as ${kind}, which no slot of ${k.id} takes`);
  }
  for (const c of matrix.copy.chrome) {
    const holders = catalog.kinds.filter((k) => k.holds?.includes(c.item));
    if (holders.length !== 1) { out.push(`chrome item ${c.item} is held by ${holders.length ? holders.map((k) => k.id).join(" and ") : "no kind"}; exactly one kind holds it`); continue; }
    if (!fits(holders[0], c.kind)) out.push(`chrome item ${c.item} is written as ${c.kind}, which no slot of ${holders[0].id} takes`);
  }
  for (const k of catalog.kinds) {
    if (!catalog.layouts[k.layout]) out.push(`${k.id} takes layout ${k.layout}, which the catalog does not describe`);
    for (const id of duplicates(k.slots.map((s) => s.id))) out.push(`${k.id} has two slots named ${id}`);
    for (const s of k.slots) {
      for (const m of s.kinds) if (!messageKinds.includes(m)) out.push(`${k.id}.${s.id} takes ${m}, which is not a message kind`);
      if (s.element === "a") for (const m of s.kinds) if (!LEADS.includes(m)) out.push(`${k.id}.${s.id} renders a link but takes ${m}, which carries no destination`);
    }
    for (const m of duplicates(k.slots.flatMap((s) => s.kinds))) out.push(`${k.id} has more than one slot taking ${m}, so a ${m} message has no one place`);
    for (const g of k.gathers ?? []) {
      const slot = k.slots.find((s) => s.id === g.slot);
      if (!slot) { out.push(`${k.id} gathers ${g.item} into slot ${g.slot}, which it does not have`); continue; }
      if (!matrix.items[g.item]) { out.push(`${k.id} gathers ${g.item}, which is not a matrix item`); continue; }
      const kind = matrix.copy.kinds[g.item];
      if (kind && !slot.kinds.includes(kind as Slot["kinds"][number])) out.push(`${k.id} gathers ${g.item}, written as ${kind}, into ${g.slot}, which does not take it`);
    }
    for (const id of duplicates((k.gathers ?? []).map((g) => g.slot))) out.push(`${k.id} gathers two items into slot ${id}`);
  }
  const h1 = catalog.kinds.flatMap((k) => k.slots.filter((s) => s.element === "h1").map((s) => `${k.id}.${s.id}`));
  if (h1.length !== 1) out.push(`exactly one slot renders the page's h1, and the catalog has ${h1.length ? h1.join(", ") : "none"}`);
  return out;
}

/**
 * Places every message into a container. A section's container is the kind its component names, in sitemap order; the
 * chrome's containers are the kinds that hold chrome items. A message finds its section by its page and item, else by
 * its id (elementId), and a chrome message by its item or id. Within the container it fills the one slot that takes its
 * kind; a section the container's kind gathers fills the slot the kind names for it and has no container of its own. Everything that does not fit is a problem, so no word is ever left loose.
 */
export function placeMessages(catalog: ContainerCatalog, pages: readonly Page[], messages: readonly Message[]): Placement {
  const problems: Problem[] = [];
  const kinds = new Map(catalog.kinds.map((k) => [k.id, k]));
  const at = new Map<string, { container: Container | null; kind: Kind | null; page: string | null }>();
  // A kind's template may gather other sections of the same page (the Hero holds who-for and next-step): each gathered
  // item's message fills the named slot of the gathering container, and the gathered section renders no container.
  const gathered = new Map<string, { item: string; slot: string }>();
  const laid: PageLayout[] = pages.map((p) => {
    const planned = new Set(p.sections.map((s) => s.item));
    const into = new Map<string, { by: string; slot: string }>();
    for (const s of p.sections) for (const g of kinds.get(s.component)?.gathers ?? []) if (g.item !== s.item && planned.has(g.item) && !into.has(g.item)) into.set(g.item, { by: s.item, slot: g.slot });
    const own = new Map<string, Container>();
    const containers = p.sections.flatMap((s) => {
      if (into.has(s.item)) return [];
      const k = kinds.get(s.component) ?? null;
      const container = k ? { item: s.item, kind: k.id, slots: {} } : null;
      if (container) own.set(s.item, container);
      at.set(elementId(p.path, s.item), { container, kind: k, page: p.path });
      if (!k) problems.push({ code: "no-kind", page: p.path, item: s.item, message: `${p.path} ${s.item} names component ${s.component}, which the catalog has no kind for` });
      return container ? [container] : [];
    });
    for (const [item, g] of into) {
      const container = own.get(g.by) ?? null;
      at.set(elementId(p.path, item), { container, kind: container ? kinds.get(container.kind) ?? null : null, page: p.path });
      gathered.set(elementId(p.path, item), { item, slot: g.slot });
    }
    return { path: p.path, containers };
  });
  const chrome: Container[] = catalog.kinds.filter((k) => k.holds?.length).map((k) => {
    const container = { item: k.landmark, kind: k.id, slots: {} };
    for (const item of k.holds ?? []) at.set(elementId(null, item), { container, kind: k, page: null });
    return container;
  });
  for (const m of messages) {
    const key = m.item ? elementId(m.page ?? null, m.item) : m.id;
    const target = at.get(key) ?? at.get(m.id);
    if (!target) { problems.push({ code: "unplaced", id: m.id, message: `message ${m.id} names no section of any page and no chrome item, so its words have no container` }); continue; }
    if (!target.container || !target.kind) continue;
    const where = target.page ? `${target.page} ${target.container.item}` : target.container.kind;
    const g = gathered.get(key) ?? gathered.get(m.id);
    const slot = g ? target.kind.slots.find((s) => s.id === g.slot && s.kinds.includes(m.kind)) : target.kind.slots.find((s) => s.kinds.includes(m.kind));
    if (!slot) { problems.push({ code: "kind-refused", id: m.id, ...(target.page ? { page: target.page } : {}), item: target.container.item, message: `message ${m.id} is a ${m.kind}, which no slot of ${target.kind.id} (${where}) takes` }); continue; }
    const had = target.container.slots[slot.id];
    if (had) { problems.push({ code: "filled-twice", id: m.id, item: target.container.item, message: `${where} slot ${slot.id} holds ${had} already, so message ${m.id} has no place` }); continue; }
    target.container.slots[slot.id] = m.id;
    if (slot.element === "a" && (!m.destination || m.destination.kind === "none")) problems.push({ code: "leads-nowhere", id: m.id, item: target.container.item, message: `message ${m.id} fills the link ${target.kind.id}.${slot.id} and leads nowhere` });
  }
  const empty = (c: Container, page: string | null) => {
    const k = kinds.get(c.kind);
    for (const s of k?.slots ?? []) if (s.required && !c.slots[s.id])
      problems.push({ code: "required-empty", ...(page ? { page } : {}), item: c.item, message: `${page ? `${page} ${c.item}` : c.kind} has nothing in its required slot ${s.id} (${s.kinds.join(" or ")})` });
  };
  for (const p of laid) {
    for (const c of p.containers) empty(c, p.path);
    const h1 = p.containers.filter((c) => kinds.get(c.kind)?.slots.some((s) => s.element === "h1" && c.slots[s.id]));
    if (h1.length > 1) problems.push({ code: "two-h1", page: p.path, message: `${p.path} renders ${h1.length} h1 headings (${h1.map((c) => c.item).join(", ")}); a page has one` });
  }
  for (const c of chrome) empty(c, null);
  return { pages: laid, chrome, problems };
}

const STYLESHEET = /\.(?:css|scss|sass|less|styl)$/;
const IMPORT = /(?:\bfrom\s+|\bimport\s+|\brequire\(\s*)["']([^"']+)["']/g;
const RAW_COLOUR = /(?<![\w&])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b/;
const COLOUR_FUNCTION = /\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color-mix)\(/;
const PALETTE = /\b(?:bg|text|border|ring|fill|stroke|from|via|to|outline|decoration|divide|accent|caret|shadow|placeholder)-(?:(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}|black|white)\b/;
const INLINE_STYLE = /\bstyle\s*=\s*[{"']/;
const STYLE_TAG = /<style[\s>]/;
const COMMENT = /^\s*(?:\/\/|\/\*|\*|\{\s*\/\*)/;

const forbiddenModule = (module: string, prefix: string) => (prefix.endsWith("/") ? module.startsWith(prefix) : module === prefix || module.startsWith(`${prefix}/`));

/**
 * What one container's source breaks. A container is built only with the stack the catalog names and is styled only with
 * utilities that read design tokens, so a stylesheet, a forbidden framework's import or class, a raw colour, a colour
 * function, a default palette colour, an inline style or a <style> element is a problem, named with its line.
 */
export function sourceProblems(path: string, code: string, catalog: ContainerCatalog): string[] {
  if (STYLESHEET.test(path)) return [`${path}: a container keeps no stylesheet of its own; style it with utilities that read design tokens`];
  const out: string[] = [];
  code.split("\n").forEach((line, i) => {
    if (COMMENT.test(line)) return;
    const at = `${path}:${i + 1}`;
    for (const [, module] of line.matchAll(IMPORT))
      for (const f of catalog.stack.forbidden) if (f.imports.some((p) => forbiddenModule(module, p))) out.push(`${at}: imports ${module}, which is ${f.name}; build with ${catalog.stack.components}`);
    if (/\bclass(?:Name)?\b|\bcn\(/.test(line))
      for (const f of catalog.stack.forbidden) for (const c of f.classes) if (line.includes(c)) out.push(`${at}: uses the class ${c.trim()}, which is ${f.name}`);
    if (RAW_COLOUR.test(line)) out.push(`${at}: a raw colour (${line.match(RAW_COLOUR)?.[0]}); use a design token`);
    if (COLOUR_FUNCTION.test(line)) out.push(`${at}: a colour function (${line.match(COLOUR_FUNCTION)?.[0]}); use a design token`);
    if (PALETTE.test(line)) out.push(`${at}: a palette colour (${line.match(PALETTE)?.[0]}); use a utility that reads a design token`);
    if (INLINE_STYLE.test(line)) out.push(`${at}: an inline style; use utilities`);
    if (STYLE_TAG.test(line)) out.push(`${at}: a <style> element; use utilities`);
  });
  return out;
}
