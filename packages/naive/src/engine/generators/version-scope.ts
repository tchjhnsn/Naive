// Record generator for a version scope (EE-264). The agent asks for the version, the product, the part of the vision
// this version reaches and what it includes; it asks for the exclusions too, because what a version leaves out is
// half of a cut. The generator derives the id from the version (1.4.0 is 1-4-0) unless one is given, starts the
// status at proposed, and refuses a version that is not Semantic Versioning 2.0.0, a scope that includes nothing and
// a scope that commits itself: only a person commits what a version ships. The draft goes to the write chain for
// product/versions/<id>.json (route product/versions/[id]).
import { cli, drop, questions, schemaOf, slug, validate } from "./generate.ts";
import { isSemver } from "../version-scopes.ts";
import type { VersionScope } from "../../records/types/records.d.ts";

export const record = "version-scope";
const DERIVED = ["id", "venture", "status", "committed_by", "committed_at", "shipped_at", "superseded_by"];
export const describe = () => ({ record, ask: questions(schemaOf(record)).filter((q: { field: string }) => !DERIVED.includes(q.field)),
  derived: { id: "from the version unless given (1.4.0 is 1-4-0)", status: "proposed", committed_by: "a person, through mentura accept: an agent never commits a scope" } });

export function draft(a: Partial<VersionScope>) {
  if (!a.version || !a.product || !a.vision?.statement) return { ok: false, record, errors: ["a version scope needs its version, its product, and the part of the vision this version reaches (vision.statement)"] };
  if (!isSemver(a.version)) return { ok: false, record, errors: [`${a.version} is not a Semantic Versioning 2.0.0 version: major.minor.patch, with an optional prerelease and build (1.4.0, 2.0.0-rc.1)`] };
  if (!a.includes?.length) return { ok: false, record, errors: ["a version ships something: name at least one capability or requirement in includes"] };
  const committed = DERIVED.filter((f) => f !== "id" && f !== "venture" && f !== "status" && a[f as keyof VersionScope] !== undefined);
  const set = [...(a.status && a.status !== "proposed" ? ["status"] : []), ...committed];
  if (set.length) return { ok: false, record, errors: [`only a person commits what a version ships, so a draft is proposed and names nobody (drop ${set.join(", ")}); a person commits it with mentura accept`] };
  const id = slug(a.id ?? a.version);
  const rec = drop({ id, venture: a.venture, version: a.version, product: a.product, vision: a.vision, includes: a.includes,
    excludes: a.excludes, status: "proposed" as const, summary: a.summary, note: a.note }) as VersionScope;
  const v = validate(record, rec);
  return { ok: v.ok, record, route: `product/versions/${id}`, draft: rec, errors: v.errors };
}

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli({ record, describe, draft });
