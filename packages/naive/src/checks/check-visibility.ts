#!/usr/bin/env node
// The publish check for field visibility: every fact a public page uses must come through the gate.
// A page's <Fact name="..."/> or <FactList name="..."/> reads a facts file (generated/venture-facts.json), which
// the app's facts builder writes through packages/naive/src/engine/visibility.ts, in the publish build
// (packages/naive/src/functions/marketing-and-sales/marketing/publish-build.ts). The pages and the facts file belong to the app that publishes
// them, so both are named on the command line. A name the gate refused (the field
// is internal, its approved wording changed, or no person approved it) is missing there: the page would
// silently drop it, so this check fails and names the field a person must approve. A fact present in the
// file whose source field is no longer public, or whose variant is not approved, fails too.
//
//   node packages/naive/src/checks/check-visibility.ts <venture dir> --content <pages dir> --facts <venture-facts.json> [--json]
// Exit 1 when a page uses a refused fact.
//
// The pages and the facts file are read through VentureFs (EE-125), and the CLI runs that one Effect at the edge.
// Each field's visibility is still read by packages/naive/src/engine/visibility.ts.

import { Effect } from "effect";
import { join, resolve } from "node:path";
import type { IoError, NotFound, ParseError } from "../core/effect/errors.ts";
import { readJson, VentureFs } from "../core/effect/fs.ts";
import { runMain } from "../core/effect/run.ts";
import { publicValue, visibilityOf } from "../engine/visibility.ts";

type Read = IoError | NotFound | ParseError;

// Which record field each fact name stands for (the fields a facts builder asks for).
export const FACT_FIELDS: Record<string, [string, string]> = {
  problem: ["foundation/problem.json", "statement"],
  segment: ["foundation/problem.json", "segment"],
  forms: ["foundation/problem.json", "forms"],
  promise: ["venture.json", "core.promise"],
  tagline: ["marketing/decisions/tagline.decision.json", "answer"],
};

/** Every .mdx page under d. */
const pagesUnder = Effect.fnUntraced(function* (d: string): Effect.fn.Return<string[], never, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const out: string[] = [];
  for (const name of yield* fs.list(d).pipe(Effect.orElseSucceed((): string[] => []))) {
    if (yield* fs.isDirectory(join(d, name))) out.push(...(yield* pagesUnder(join(d, name))));
    else if (name.endsWith(".mdx")) out.push(join(d, name));
  }
  return out;
});

/** The fact names the pages use: { name: [page, ...] }. */
export const factsUsed = Effect.fn("factsUsed")(function* (content: string): Effect.fn.Return<Record<string, string[]>, Read, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const used: Record<string, string[]> = {};
  for (const f of yield* pagesUnder(content)) {
    const text = (yield* fs.readText(f)).replace(/\{\/\*[\s\S]*?\*\/\}/g, "");
    for (const m of text.matchAll(/<(?:Fact|FactList)\s+name="([^"]+)"/g)) (used[m[1]] ??= []).push(f.slice(content.length + 1));
  }
  return used;
});

/** One fact a page uses that the gate refused, or that the facts file lacks. */
export type Refusal = { name: string, record: string, field: string, visibility: string, why: string, pages: string[] };

/**
 * Each refusal: { name, record, field, visibility, why, pages }.
 * dir is the venture; where holds the app's pages (MDX) and its facts file.
 */
export const refusals = Effect.fn("visibilityRefusals")(function* (dir: string, { content, facts }: { content: string, facts: string }): Effect.fn.Return<Refusal[], Read, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const have = ((yield* fs.exists(facts)) ? yield* readJson(facts) : {}) as Record<string, unknown>;
  const out: Refusal[] = [];
  for (const [name, pages] of Object.entries(yield* factsUsed(content))) {
    const at = FACT_FIELDS[name];
    if (!at) continue; // not a record field (phases come from the method, terms from the docs)
    const [rel, field] = at;
    const ok = publicValue(dir, rel, field);
    const v = visibilityOf(dir, rel, field);
    if (!ok) out.push({ name, record: rel, field, visibility: v.visibility, why: v.stale ?? (v.visibility === "variant" ? "a variant field with no approved public variant" : "internal: no person approved it as public"), pages });
    else if (!have[name]) out.push({ name, record: rel, field, visibility: v.visibility, why: "approved, but the facts file is stale: rebuild it through the publish build", pages });
  }
  return out;
});

if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2);
  const opt = (n: string): string | undefined => argv.includes(`--${n}`) ? argv[argv.indexOf(`--${n}`) + 1] : undefined;
  const content = opt("content"), facts = opt("facts");
  if (!argv[0] || argv[0].startsWith("--") || !content || !facts) { console.error("usage: node packages/naive/src/checks/check-visibility.ts <venture dir> --content <pages dir> --facts <venture-facts.json> [--json]"); process.exit(2); }
  const dir = resolve(argv[0]);
  await runMain(Effect.map(refusals(dir, { content: resolve(content), facts: resolve(facts) }), (r) => {
    if (argv.includes("--json")) console.log(JSON.stringify(r, null, 2));
    else {
      for (const x of r) console.error(`REFUSED  <Fact name="${x.name}"> on ${x.pages.join(", ")}: ${x.record}#${x.field} is ${x.visibility} (${x.why}). A person approves it: mentura visibility ${x.record.replace(/\.json$/, "")} ${x.field} --venture <id> --public --by <name>, or writes an approved variant (variant_of: ${x.record}#${x.field})`);
      if (!r.length) console.log("every fact the public pages use is public or an approved variant");
    }
    if (r.length) process.exitCode = 1;
  }));
}
