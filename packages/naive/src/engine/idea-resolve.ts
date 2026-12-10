#!/usr/bin/env node
// The first door (EE-271, docs/design/MAKERS_TARGET_BASELINE_GAP_2026-11-29.md section 8): the moment a person's idea
// becomes a business is marked on the idea. A founder idea (founder-idea.schema.json) lives at the workspace level, at
// people/<person-id>/ideas/<id>.json or founders/<handle>/ideas/<id>.json, and resolving it sets `resolved`: the
// business's folder relative to the workspace, when, and who.
//
//   naive capture resolve <idea> --venture <dir> --by <person> [--override --why <text>] [--json]
//   node packages/naive/src/engine/idea-resolve.ts <workspace> <idea> --venture <dir> --by <person> [--override --why <text>] [--json]
//
// <idea> is the idea's id, or its path relative to the workspace when two people's ideas share an id. It is a person's
// act: it refuses an acting agent, a missing --by and a name that is no person of that business (refusedPerson in
// packages/naive/src/engine/decisions.ts). It refuses a business outside the workspace or with no venture.json. An idea
// already resolved is refused unless the person passes --override with a reason (--why): the new resolution keeps the
// one it overrode in `replaces`, and the provenance line keeps the override. Resolving also sets the idea's status to
// in-venture, which the schema reads as a venture grew from it.
//
// Neither the router nor the record writer's schema check serves a workspace-level record, so the idea is checked
// against founder-idea.schema.json here first and written through writeRecordEffect with the workspace as its folder:
// the line goes to the workspace's provenance.jsonl with the bytes in its blob store, beside the meta/provenance.jsonl
// log that captures and renames append to.
//
// Seeding (plan item 9 of docs/design/IDEA_GENERATOR_2026-11-30.md, in part). When the idea has a profile beside it
// (people/<person-id>/ideas/<id>.profile.json, EE-279), each slot the person confirmed whose value has the same shape
// in the business seeds it: industry and ambition go to venture.json's fields of the same name, which no route
// serves, so they are written through writeRecordEffect in the person's name. A field the business already holds is
// kept, so a resolve run again writes nothing new. A slot nobody confirmed seeds nothing, because only a person picks.
// The other slots (offering, problem, revenue, team, customer, place, practice, resources) go to records the router
// serves under its gate and the prerequisite lock (the problem waits on a pre-registration, EE-220), which this module
// may not call, so seeding them is not built and the result names each one.
//
// Reading and writing are an Effect through VentureFs (EE-125).

import { isAbsolute, join, relative, resolve } from "node:path";
import { Effect } from "effect";
import { CannotRun, NotFound, Refused, SchemaInvalid, type NaiveError } from "../core/effect/errors.ts";
import { VentureFs, readJson } from "../core/effect/fs.ts";
import { runMain } from "../core/effect/run.ts";
import { agentFromEnv } from "../core/provenance.ts";
import { validateValue } from "../records/validate.ts";
import { writeRecordEffect } from "../store/record-write.ts";
import { refusedPerson } from "./decisions.ts";
import type { FounderIdea, IdeaProfile, Venture } from "../records/types/records.d.ts";
import { slotStatus } from "./kinds/idea-slot.ts";
import { now as clockNow } from "../platform/clock.ts";
import { ventureFile } from "../core/venture-paths.ts";
import { isVentureDirEffect } from "../core/venture-paths-effect.ts";

/** The resolution an idea carries. */
export type Resolution = NonNullable<FounderIdea["resolved"]>;
/** What became of one slot of the idea's profile when the idea was resolved. */
export type Seeded = { slot: string; outcome: "seeded" | "kept" | "unconfirmed" | "empty" | "not-built"; why: string };
/** What resolving wrote: the idea's path in the workspace, the resolution, the provenance line's hash, and what seeded the business. */
export type Resolved = { idea: string; path: string; resolved: Resolution; provenance: string; seeded: Seeded[] };

/** The slots whose confirmed value seeds a venture.json field of the same shape, by the field's name. */
export const SEEDS: Readonly<Record<string, keyof Venture>> = { industry: "industry", ambition: "ambition" };
/** Where each other slot would seed the business, which is not built. */
const UNSEEDED: Readonly<Record<string, string>> = {
  offering: "a product card per offering (products/<id>.json)",
  revenue: "the product card's revenue_description",
  problem: "foundation/problem.json as a hypothesis, which the prerequisite lock holds until a pre-registration is live",
  customer: "markets/primary.json customer_type",
  team: "people/people.json skills and hours_per_week",
  place: "markets/primary.json",
  practice: "a practices vocabulary (plan item 4)",
  resources: "the Venture Anatomy capital cells",
};

/**
 * What the profile seeds in the business: the fields to set and what became of every slot. A confirmed slot seeds a
 * field the business does not hold yet; a field it holds is kept. Pure.
 */
export function seedPlan(profile: IdeaProfile, venture: Venture): { patch: Partial<Venture>; seeded: Seeded[] } {
  const patch: Record<string, unknown> = {};
  const seeded: Seeded[] = [];
  const slots = profile.slots as Record<string, { value: unknown; confirmed?: boolean } | undefined>;
  for (const slot of [...Object.keys(SEEDS), ...Object.keys(UNSEEDED)]) {
    const s = slots[slot], status = slotStatus(s), field = SEEDS[slot];
    if (status === "empty") seeded.push({ slot, outcome: "empty", why: "nobody filled it" });
    else if (status === "unconfirmed") seeded.push({ slot, outcome: "unconfirmed", why: "the person has not confirmed it, so it seeds nothing" });
    else if (!field) seeded.push({ slot, outcome: "not-built", why: `it would seed ${UNSEEDED[slot]}` });
    else if (venture[field] !== undefined) seeded.push({ slot, outcome: "kept", why: `venture.json already holds ${field}` });
    else { patch[field] = s!.value; seeded.push({ slot, outcome: "seeded", why: `venture.json ${field}` }); }
  }
  return { patch: patch as Partial<Venture>, seeded };
}
/** Who resolves, and whether they override an earlier resolution. */
export type ResolveInput = { idea: string; venture: string; by?: string; override?: boolean; why?: string; now?: Date };

/** The folders under a workspace that hold people's ideas, one person each (EE-114, and founders/ until it moves). */
const OWNERS = ["people", "founders"];
const ID = /^[a-z0-9-]+$/;
const inside = (rel: string): boolean => rel !== "" && !rel.startsWith("..") && !isAbsolute(rel);

/** The idea's path relative to the workspace: the path given, or the one file named <id>.json in an owner's ideas/. */
export const findIdea = Effect.fn("findIdea")(function* (root: string, idea: string): Effect.fn.Return<string, NotFound | Refused | NaiveError, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  if (idea.includes("/")) {
    const rel = relative(root, resolve(root, idea));
    if (!inside(rel)) return yield* new Refused({ rule: "idea-path", message: `${idea} is outside the workspace` });
    if (!(yield* fs.exists(join(root, rel)))) return yield* new NotFound({ what: "idea", path: rel });
    return rel;
  }
  if (!ID.test(idea)) return yield* new Refused({ rule: "idea-path", message: `${idea} is not an idea id (lowercase letters, digits and hyphens) or a path` });
  const hits: string[] = [];
  for (const owners of OWNERS) {
    for (const who of yield* fs.list(join(root, owners))) {
      const rel = join(owners, who, "ideas", `${idea}.json`);
      if (yield* fs.exists(join(root, rel))) hits.push(rel);
    }
  }
  if (!hits.length) return yield* new NotFound({ what: `idea ${idea} in people/*/ideas/ or founders/*/ideas/`, path: root });
  if (hits.length > 1) return yield* new Refused({ rule: "idea-path", message: `two ideas are named ${idea}: ${hits.join(", ")}. Name one by its path` });
  return hits[0];
});

/** Marks the idea resolved into the business. A person's act; an idea already resolved needs --override with a reason. */
export const resolveIdeaEffect = Effect.fn("resolveIdeaEffect")(function* (root: string, o: ResolveInput): Effect.fn.Return<Resolved, NaiveError, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const ws = resolve(root);
  if (!o.by) return yield* new Refused({ rule: "person-only", message: "resolving an idea into a business needs the person's name (--by)" });
  const dir = resolve(o.venture);
  const venture = relative(ws, dir);
  if (!inside(venture)) return yield* new Refused({ rule: "idea-venture", message: `${o.venture} is not a business inside the workspace ${ws}` });
  if (!(yield* isVentureDirEffect(dir))) return yield* new NotFound({ what: "venture.json", path: dir });
  const refused = yield* Effect.sync(() => refusedPerson(dir, o.by));
  if (refused) return yield* new Refused({ rule: "person-only", message: `only a person resolves an idea into a business: ${refused}` });
  if (o.override && !o.why?.trim()) return yield* new Refused({ rule: "idea-resolved", message: "an override needs the person's reason (--why)" });

  const path = yield* findIdea(ws, o.idea);
  const idea = (yield* readJson(join(ws, path))) as FounderIdea;
  const before = idea.resolved;
  if (before && !o.override) {
    return yield* new Refused({ rule: "idea-resolved", message: `${path} was resolved into ${before.venture} by ${before.by} at ${before.at}. To resolve it again, pass --override with your reason (--why), which is recorded` });
  }
  const resolved: Resolution = { venture, at: (o.now ?? clockNow()).toISOString(), by: o.by, ...(before ? { replaces: { venture: before.venture, at: before.at, by: before.by } } : {}) };
  const next: FounderIdea = { ...idea, status: "in-venture", resolved };
  const checked = validateValue("founder-idea.schema.json", next);
  if (checked.status !== 0) return yield* new SchemaInvalid({ schema: "founder-idea.schema.json", errors: (checked.stdout || checked.stderr).trim().split("\n").filter(Boolean) });

  // Seed the business first: a seed already written is kept on a rerun, while a resolution already written refuses
  // a rerun, so a run cut off between the two writes can always be finished by running it again.
  const seeded = yield* seedVenture(ws, dir, path, o.by);
  const entry = yield* writeRecordEffect(ws, path, next, {
    agent: agentFromEnv("person", "cli", { id: o.by }),
    note: `resolved idea ${idea.id} into the business ${venture} (EE-271)`,
    ...(before && o.why ? { override: { rule: "idea-resolved", by: o.by, why: o.why.trim(), missing: [`${path} was resolved into ${before.venture} by ${before.by} at ${before.at}`] } } : {}),
  });
  return { idea: idea.id, path, resolved, provenance: entry.hash, seeded };
});

/** Seeds venture.json from the confirmed slots of the idea's profile, in the person's name. No profile seeds nothing. */
const seedVenture = Effect.fn("seedVenture")(function* (ws: string, dir: string, path: string, by: string): Effect.fn.Return<Seeded[], NaiveError, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const profilePath = join(ws, path.replace(/\.json$/, ".profile.json"));
  if (!(yield* fs.exists(profilePath))) return [];
  const profile = (yield* readJson(profilePath)) as IdeaProfile;
  const venture = (yield* readJson(ventureFile(dir, "venture.json"))) as Venture;
  const { patch, seeded } = seedPlan(profile, venture);
  if (!Object.keys(patch).length) return seeded;
  const next = { ...venture, ...patch };
  const checked = validateValue("venture.schema.json", next);
  if (checked.status !== 0) return yield* new SchemaInvalid({ schema: "venture.schema.json", errors: (checked.stdout || checked.stderr).trim().split("\n").filter(Boolean) });
  yield* writeRecordEffect(dir, "venture.json", next, { agent: agentFromEnv("person", "cli", { id: by }), note: `seeded ${Object.keys(patch).join(" and ")} from the confirmed slots of ${path} (EE-279)` });
  return seeded;
});

if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2);
  const valued = ["--venture", "--by", "--why"];
  const flag = (name: string): string | undefined => { const i = argv.indexOf(name); return i < 0 ? undefined : argv[i + 1]; };
  const [root, idea] = argv.filter((a, i) => !a.startsWith("--") && !valued.includes(argv[i - 1]));
  const usage = "usage: node packages/naive/src/engine/idea-resolve.ts <workspace> <idea> --venture <dir> --by <person> [--override --why <text>] [--json]";
  await runMain(Effect.gen(function* () {
    const venture = flag("--venture");
    if (!root || !idea || !venture) return yield* new CannotRun({ message: usage });
    const out = yield* resolveIdeaEffect(root, { idea, venture, by: flag("--by"), override: argv.includes("--override"), why: flag("--why") });
    const seeds = out.seeded.map((x) => `  ${x.slot.padEnd(10)} ${x.outcome}: ${x.why}`);
    console.log(argv.includes("--json") ? JSON.stringify(out, null, 2) : [`resolved ${out.path} into ${out.resolved.venture}, by ${out.resolved.by} at ${out.resolved.at}${out.resolved.replaces ? ` (overriding the resolution into ${out.resolved.replaces.venture})` : ""}`, ...(seeds.length ? ["seeded from the idea's profile:", ...seeds] : [])].join("\n"));
  }));
}
