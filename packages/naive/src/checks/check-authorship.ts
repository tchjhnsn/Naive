#!/usr/bin/env node
// Checks the authorship a venture records (EE-264): which licence a product or an artifact is offered under, and who
// contributed what. Both are standards Naive adopts and does not invent: a licence is an SPDX license expression
// (reference spdx-license-list) and a contribution is a CRediT role (ANSI/NISO Z39.104-2022, reference
// niso-2022-credit). The schemas hold one record's shape; this checks what crosses files, so it names the identifier
// the SPDX release does not hold and the contributor the venture does not have.
//
//   node packages/naive/src/checks/check-authorship.ts <workspace or venture dir> [--json]
//
// Errors (exit 1):
//   license       a license that is not an SPDX license expression, or that names an identifier the committed release
//                 does not hold (packages/naive/src/functions/spdx-licenses.json)
//   credit        a contributor role that is not one of the 14 CRediT roles in contributor.schema.json
//   person        a person contributor who is no person of the venture (people/people.json)
//   role          an agent contributor whose id is no role Naive knows: the role library, the venture's own roles at
//                 governance/roles/<id>/role.json, or a function agent such as products-agent; or one whose role is a
//                 role a person holds, which is never deployed as an agent (EE-235)
//   twice         a contributor with two entries, which splits its credit
//   release       the committed SPDX release naming a reference no layer holds, or one Naive cannot read
//
// Warnings: a license that names an identifier SPDX has deprecated (it still parses, so it never fails).
//
// A licence and a contributor list are optional: a venture that records neither passes. Reading is an Effect through
// VentureFs (EE-125) and the rules are pure (authorshipProblems), so the test runs them on records with no venture on
// disk. It reads and writes nothing else, and calls no model.

import { Effect } from "effect";
import { join } from "node:path";
import { CannotRun, type NaiveError } from "../core/effect/errors.ts";
import { VentureFs, readJson } from "../core/effect/fs.ts";
import { describe, runMain } from "../core/effect/run.ts";
import { ventureFile } from "../core/venture-paths.ts";
import { isPersonRole, knownRoles, loadRoles } from "../engine/agents/roles.ts";
import { licenseIds, parseLicenseExpression, type SpdxIds } from "../engine/spdx.ts";
import { readSchema } from "../records/index.ts";
import { referenceIds } from "./check-activities.ts";
import { venturesIn } from "./check-goals.ts";
import type { Contributor, SpdxLicenses } from "../records/types/records.d.ts";

/** The committed SPDX release: the identifiers every license expression is read against. */
export const SPDX_FILE = "packages/naive/src/functions/spdx-licenses.json";
const LAYERS = "packages/naive/src/records/layers";
// EE_ROOT points the check at another copy of the repository (used by packages/naive/src/checks/test.ts).
const root = process.env.EE_ROOT?.replace(/\/?$/, "/") ?? new URL("../../../..", import.meta.url).pathname;

/** A product card or an artifact record, as the authorship rules read it. */
export interface Authored {
  readonly file: string,
  readonly license?: string,
  readonly contributors?: readonly Contributor[],
}
/** What the rules read for one venture. */
export interface AuthorshipInputs {
  readonly venture: string,
  readonly records: readonly Authored[],
  /** The ids in people/people.json, and whether the venture has a roster at all. */
  readonly people: ReadonlySet<string>,
  readonly roster: boolean,
  readonly roles: ReadonlySet<string>,
  /** The known roles a person holds (kind person), which are never deployed as an agent (EE-235). */
  readonly person_roles: ReadonlySet<string>,
  readonly spdx: SpdxIds,
  readonly credit: ReadonlySet<string>,
}
/** What is wrong, and what is only worth saying. */
export interface Problems { readonly errors: string[], readonly warnings: string[] }

/** The 14 CRediT roles, from the one place they are written: the enum in contributor.schema.json. */
export function creditRoles(): Set<string> {
  const schema = readSchema("contributor") as { properties?: { roles?: { items?: { enum?: unknown } } } };
  const values = schema.properties?.roles?.items?.enum;
  if (!Array.isArray(values) || !values.length) throw new Error("contributor.schema.json names no CRediT roles");
  return new Set(values.map(String));
}

/** Everything wrong with one venture's authorship. Pure. */
export function authorshipProblems(i: AuthorshipInputs): Problems {
  const errors: string[] = [], warnings: string[] = [];
  for (const rec of i.records) {
    const at = `${i.venture}/${rec.file}`;
    if (rec.license !== undefined) {
      const parsed = parseLicenseExpression(rec.license, i.spdx);
      if (!parsed.ok) errors.push(`${at}: license ${JSON.stringify(rec.license)} is not an SPDX license expression: ${parsed.error}`);
      else for (const id of parsed.deprecated) warnings.push(`${at}: license names ${id}, which SPDX has deprecated: name the identifier that replaced it`);
    }
    const seen = new Set<string>();
    for (const c of rec.contributors ?? []) {
      const who = `${c.kind} ${c.id}`;
      if (seen.has(who)) errors.push(`${at}: credits ${who} twice; one contributor has one entry, with every role it holds`);
      seen.add(who);
      for (const role of c.roles ?? []) if (!i.credit.has(role)) errors.push(`${at}: ${c.id} is credited with ${role}, which is not one of the 14 CRediT roles (packages/naive/src/records/contributor.schema.json)`);
      if (!(c.roles ?? []).length) errors.push(`${at}: ${c.id} is credited with no role; say what they did`);
      if (c.kind === "person" && !i.people.has(c.id)) {
        errors.push(i.roster
          ? `${at}: credits ${c.id} as a person, but people/people.json has no ${c.id}`
          : `${at}: credits ${c.id} as a person, but the venture has no people/people.json to name them in`);
      }
      if (c.kind === "agent" && !i.roles.has(c.id)) {
        errors.push(`${at}: credits ${c.id} as the role that ran an agent, which is no role Naive knows: name a role in the role library, one of the venture's own roles at governance/roles/${c.id}/role.json, or a function agent such as products-agent`);
      } else if (c.kind === "agent" && i.person_roles.has(c.id)) {
        errors.push(`${at}: credits ${c.id} as the role that ran an agent, but ${c.id} is a role a person holds and is never deployed as an agent (EE-235): credit the person, or the agent role that did the work`);
      }
    }
  }
  return { errors, warnings };
}

const jsonIn = (dir: string) => Effect.gen(function* () {
  const fs = yield* VentureFs;
  const out: { file: string, body: unknown }[] = [];
  for (const name of (yield* fs.list(dir)).filter((n) => n.endsWith(".json"))) {
    out.push({ file: name, body: yield* readJson(join(dir, name)).pipe(Effect.orElseSucceed(() => null)) });
  }
  return out;
});

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** One venture's products and artifacts, its people and the roles it may name, read from disk. */
export const authorshipOf = (dir: string, venture: string, shared: { spdx: SpdxIds, credit: ReadonlySet<string> }): Effect.Effect<AuthorshipInputs, NaiveError, "naive/VentureFs"> =>
  Effect.gen(function* () {
    const fs = yield* VentureFs;
    const records: Authored[] = [];
    // A product card sits in product/ or products/, as check-ventures reads them; an artifact in artifacts/.
    for (const folder of ["product", "products", "artifacts"]) {
      for (const { file, body } of yield* jsonIn(ventureFile(dir, folder))) {
        if (!isObject(body)) continue;
        const { license, contributors } = body;
        if (license === undefined && contributors === undefined) continue;
        // A value of the wrong type is the schema's business, not this check's, so it is read past.
        records.push({ file: `${folder}/${file}`,
          ...(typeof license === "string" ? { license } : {}),
          ...(Array.isArray(contributors) ? { contributors: contributors as Contributor[] } : {}) });
      }
    }
    const rosterFile = ventureFile(dir, "people/people.json");
    const roster = (yield* fs.exists(rosterFile)) ? yield* readJson(rosterFile).pipe(Effect.orElseSucceed(() => null)) : null;
    const listed = isObject(roster) && Array.isArray(roster.people) ? roster.people : [];
    const library = loadRoles(dir);
    return {
      venture, records, roster: roster !== null, roles: knownRoles(dir), ...shared,
      person_roles: new Set([...library].filter(([, r]) => isPersonRole(r)).map(([id]) => id)),
      people: new Set(listed.filter(isObject).map((p) => String(p.id))),
    };
  });

/** The committed SPDX release and the CRediT roles, with what is wrong with the release itself. */
export const sharedInputs = Effect.gen(function* () {
  const file = join(root, SPDX_FILE);
  const body = yield* readJson(file).pipe(Effect.mapError((e) => new CannotRun({ message: `${SPDX_FILE}: ${describe(e)}`, cause: e })));
  if (!isObject(body)) return yield* new CannotRun({ message: `${SPDX_FILE}: not a JSON object` });
  const release = body as SpdxLicenses;
  const errors: string[] = [];
  const references = yield* referenceIds;
  if (!references.has(release.source)) errors.push(`${SPDX_FILE}: source ${release.source} is not a reference id in ${LAYERS}/<layer>/references/references.json`);
  return { release, errors, spdx: licenseIds(release), credit: creditRoles() as ReadonlySet<string> };
});

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const [dir] = args.filter((a) => !a.startsWith("--"));
  const json = args.includes("--json");
  const program: Effect.Effect<void, NaiveError, "naive/VentureFs"> = Effect.gen(function* () {
    if (!dir) return yield* new CannotRun({ message: "usage: node packages/naive/src/checks/check-authorship.ts <workspace or venture dir> [--json]" });
    const roots = yield* venturesIn(dir);
    if (!roots.length) return yield* new CannotRun({ message: `no venture.json in ${dir} or below it` });
    const shared = yield* sharedInputs;
    const errors: string[] = [...shared.errors], warnings: string[] = [];
    let licensed = 0, credited = 0;
    for (const vdir of roots) {
      const name = vdir.slice(dir.length).replace(/^\/+/, "") || ".";
      const inputs = yield* authorshipOf(vdir, name, shared);
      const found = authorshipProblems(inputs);
      errors.push(...found.errors);
      warnings.push(...found.warnings);
      licensed += inputs.records.filter((r) => r.license !== undefined).length;
      credited += inputs.records.filter((r) => (r.contributors ?? []).length > 0).length;
    }
    if (json) { console.log(JSON.stringify({ ok: errors.length === 0, errors, warnings, licensed, credited, license_list_version: shared.release.license_list_version }, null, 2)); if (errors.length) process.exitCode = 1; return; }
    for (const w of warnings) console.warn(`warning: ${w}`);
    if (errors.length) { console.error(errors.join("\n")); process.exitCode = 1; return; }
    console.log(`ok  ${licensed} licensed and ${credited} credited ${licensed + credited === 1 ? "record" : "records"} in ${roots.length} ${roots.length === 1 ? "venture" : "ventures"}: every license expression parses against SPDX License List ${shared.release.license_list_version} and every contributor is one the venture has.`);
  });
  await runMain(program);
}
