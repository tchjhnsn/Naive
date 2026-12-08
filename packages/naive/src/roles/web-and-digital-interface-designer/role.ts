// The web and digital interface designer's program (EE-237, EE-280): every word on a public page sits in a named
// container. The proofs are pure, in layout.ts beside this file; these checks read what they need through VentureFs.
//
//   catalog-holds              protocol  containers.json holds against the marketing matrix and the message kinds
//   every-word-in-a-container  protocol  in a venture, every message record names a section or chrome item whose kind
//                                        takes it (no loose word, no section without a kind)
//   containers-filled          protocol  in a venture, no slot filled twice and one h1 a page; design: a required slot
//                                        left empty, a link that leads nowhere
//
// Every message record counts: a record file in marketing/message is live, because an agent's draft waits in _drafts.

import { Effect } from "effect";
import { readJson } from "../../core/effect/fs.ts";
import type { RoleContext, RoleFinding, RoleProgram } from "../../checks/role-program.ts";
import { schemaFile } from "../../records/index.ts";
import { catalogProblems, placeMessages, type Matrix, type Message, type Page, type ProblemCode } from "./layout.ts";
import type { ContainerCatalog } from "../../records/types/records.d.ts";

const here = (rel: string) => new URL(rel, import.meta.url).pathname;
const CATALOG = "packages/naive/src/roles/web-and-digital-interface-designer/containers.json";
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

const catalog = readJson(here("./containers.json")).pipe(Effect.map((c) => c as ContainerCatalog));

/** The venture's pages and messages placed into containers, or null when it plans no page. */
const placement = Effect.fnUntraced(function* (ctx: RoleContext, venture: string) {
  const maps = yield* ctx.recordsOf(venture, "marketing-sitemap");
  const map = maps.find((m) => isObject(m.body) && Array.isArray(m.body.pages));
  if (!map || !isObject(map.body)) return null;
  const pages = map.body.pages as Page[];
  const messages = (yield* ctx.recordsOf(venture, "marketing-message")).flatMap((m) => (isObject(m.body) && typeof m.body.id === "string" && typeof m.body.kind === "string" ? [m.body as Message] : []));
  return placeMessages(yield* catalog, pages, messages);
});

const finding = (rule: string, family: RoleFinding["family"], severity: RoleFinding["severity"], message: string): RoleFinding => ({ rule, family, severity, message, kind: "marketing-message" });

const RULES: Record<ProblemCode, { check: "words" | "filled"; family: RoleFinding["family"]; severity: RoleFinding["severity"] }> = {
  "unplaced": { check: "words", family: "protocol", severity: "error" },
  "no-kind": { check: "words", family: "protocol", severity: "error" },
  "kind-refused": { check: "words", family: "protocol", severity: "error" },
  "filled-twice": { check: "filled", family: "protocol", severity: "error" },
  "two-h1": { check: "filled", family: "protocol", severity: "error" },
  "required-empty": { check: "filled", family: "design", severity: "warn" },
  "leads-nowhere": { check: "filled", family: "design", severity: "warn" },
};

const placed = (check: "words" | "filled") => Effect.fnUntraced(function* (ctx: RoleContext) {
  if (!ctx.venture) return [];
  const p = yield* placement(ctx, ctx.venture);
  return (p?.problems ?? []).filter((x) => RULES[x.code].check === check).map((x) => finding(x.code, RULES[x.code].family, RULES[x.code].severity, x.message));
});

const program: RoleProgram = {
  id: "web-and-digital-interface-designer",
  checks: [
    {
      id: "catalog-holds",
      description: "The container catalog holds against the marketing matrix: every component and chrome item has a kind, slots are never ambiguous, one slot is the h1",
      run: Effect.fnUntraced(function* () {
        const matrix = (yield* readJson(here("../../functions/marketing-and-sales/marketing/site/matrix.json"))) as Matrix;
        const schema = yield* readJson(schemaFile("marketing-message"));
        const kinds = isObject(schema) && isObject(schema.$defs) && isObject(schema.$defs.kind) && Array.isArray(schema.$defs.kind.enum) ? schema.$defs.kind.enum.map(String) : [];
        return catalogProblems(yield* catalog, matrix, kinds).map((m) => ({ ...finding("catalog-holds", "protocol", "error", `${CATALOG}: ${m}`), kind: "container-catalog" }));
      }),
    },
    { id: "every-word-in-a-container", description: "Every message record names a section or chrome item whose container kind takes it", run: placed("words") },
    { id: "containers-filled", description: "No slot is filled twice and a page has one h1; a required slot left empty or a link that leads nowhere is a warning", run: placed("filled") },
  ],
};

export default program;
