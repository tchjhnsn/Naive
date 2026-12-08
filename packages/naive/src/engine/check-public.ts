#!/usr/bin/env node
// The public gate for marketing content (EE-064): marketing records are public variants of internal
// records, written by marketing agents as their own MDX, never internal records published as they are.
// Every file in marketing/content/ (or the older operations/marketing/content/) must name the internal record it is a variant of, the
// audience it is for, and whether it is published; a published file must name the person who approved
// it (EE-025). And it must not copy the internal record: any run of ten words shared with it is a leak,
// unless the run is a public field (the venture's name and tagline, a product's name).
//
//   node packages/naive/src/engine/check-public.ts <venture> [--json]

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { isVentureDir, ventureFile } from "../core/venture-paths.ts";
import { readSchema } from "../records/index.ts";
import type { Product, Venture } from "../records/types/records.d.ts";

const AUDIENCES = new Set(((readSchema("audience") as { enum?: unknown[] }).enum ?? []).filter((id): id is string => typeof id === "string"));

/** Frontmatter audience tokens that are not catalog ids. An empty value is the existing "names no audience" error. */
export function audienceErrors(value: string | undefined): string[] {
  if (value === undefined || !value.trim()) return ["names no audience"];
  const tokens = value.split(",").map((s) => s.trim()).filter(Boolean);
  if (!tokens.length) return ["names no audience"];
  return tokens.filter((token) => !AUDIENCES.has(token)).map((token) => `audience ${token} is not an audience id`);
}

export const CONTENT = "operations/marketing/content";
/** Where marketing content sits: the data model's marketing/content, then the older operations/marketing/content. */
export const CONTENT_ROOTS = ["marketing/content", CONTENT];
const RUN = 10;
const words = (s: string): string[] => s.toLowerCase().replace(/<[^>]+>/g, " ").match(/[a-z0-9$%']+/g) ?? [];
const runs = (s: string) => { const w = words(s), out = new Set<string>(); for (let i = 0; i + RUN <= w.length; i++) out.add(w.slice(i, i + RUN).join(" ")); return out; };
const strings = (x: unknown): string[] => typeof x === "string" ? [x] : Array.isArray(x) ? x.flatMap(strings) : x && typeof x === "object" ? Object.values(x).flatMap(strings) : [];

/** A content file's frontmatter: every value a string, except publish, read as true or false. */
export type Frontmatter = Record<string, string | boolean>;

export function frontmatter(text: string): { meta: Frontmatter; body: string } {
  const m = text.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) return { meta: {}, body: text };
  const meta: Frontmatter = Object.fromEntries(m[1].split("\n").map((l) => l.match(/^([a-z_]+):\s*(.*)$/)).filter((x): x is RegExpMatchArray => x !== null).map(([, k, v]) => [k, v.replace(/^["']|["']$/g, "").trim()]));
  if (meta.publish) meta.publish = meta.publish === "true";
  return { meta, body: m[2] };
}

function files(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((f) => statSync(ventureFile(dir, f)).isDirectory() ? files(ventureFile(dir, f)) : f.endsWith(".mdx") ? [ventureFile(dir, f)] : []);
}

export function check(dir: string) {
  const venture: Partial<Venture> = isVentureDir(dir) ? JSON.parse(readFileSync(ventureFile(dir, "venture.json"), "utf8")) : {};
  const publicText = [venture.name, venture.brand?.tagline].filter((t): t is string => Boolean(t));
  const pdir = join(ventureFile(dir, "products"));
  if (existsSync(pdir)) for (const f of readdirSync(pdir).filter((f) => f.endsWith(".json"))) publicText.push((JSON.parse(readFileSync(join(pdir, f), "utf8")) as Product).name ?? "");
  const allowed = new Set(publicText.flatMap((t) => [...runs(t)]));
  const results = CONTENT_ROOTS.flatMap((root) => files(ventureFile(dir, root))).map((f) => {
    const rel = relative(dir, f), { meta, body } = frontmatter(readFileSync(f, "utf8")), errors: string[] = [];
    // variant_of names a record (foundation/problem.json) or one field of it (foundation/problem.json#statement,
    // the form packages/naive/src/engine/visibility.ts variantOf reads); a field narrows the copy check to that field's text.
    const [srcRel, field] = String(meta.variant_of ?? "").split("#");
    if (!meta.variant_of) errors.push("names no internal record (variant_of): marketing content is a variant of an internal record");
    else if (!existsSync(ventureFile(dir, srcRel))) errors.push(`variant_of ${meta.variant_of} does not exist`);
    errors.push(...audienceErrors(typeof meta.audience === "string" ? meta.audience : undefined));
    if (meta.publish === undefined) errors.push("does not say whether it is published (publish: true or false)");
    if (meta.publish === true && !meta.approved_by) errors.push("is published without a person's approval (approved_by, EE-025)");
    if (meta.variant_of && existsSync(ventureFile(dir, srcRel))) {
      const src = ventureFile(dir, srcRel);
      const raw = readFileSync(src, "utf8");
      const record: unknown = src.endsWith(".json") ? JSON.parse(raw) : raw;
      const text = field && typeof record === "object" ? field.split(".").reduce<unknown>((x, k) => (x == null ? undefined : (x as Record<string, unknown>)[k]), record) : record;
      if (field && text === undefined) errors.push(`variant_of ${meta.variant_of}: the record has no field ${field}`);
      const internal = new Set(strings(text ?? "").flatMap((s) => [...runs(s)]));
      const leaks = [...runs(body)].filter((r) => internal.has(r) && !allowed.has(r));
      if (leaks.length) errors.push(`copies ${leaks.length} run(s) of ${RUN} words from ${meta.variant_of}, such as "${leaks[0]}": write the public variant in its own words`);
    }
    return { file: rel, publish: meta.publish ?? null, errors };
  });
  return { venture: venture.id ?? null, files: results.length, errors: results.filter((r) => r.errors.length), results };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const dir = process.argv[2];
  if (!dir) { console.error("usage: node packages/naive/src/engine/check-public.ts <venture> [--json]"); process.exit(2); }
  const r = check(dir);
  if (process.argv.includes("--json")) console.log(JSON.stringify(r, null, 2));
  else {
    console.log(`${r.files} marketing content file(s); ${r.errors.length} blocked at the public gate`);
    for (const x of r.errors) for (const e of x.errors) console.log(`  ${x.file}: ${e}`);
  }
  process.exit(r.errors.length ? 1 : 0);
}
