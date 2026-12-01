// Record generator for a team (EE-276), as Team Topologies defines it. The agent asks for the name, the topology, the
// mission, what the team owns, the lead and the seats. The generator derives the id from the name unless one is given,
// starts with no interactions and Team Topologies as the reference, and refuses a topology or a mode outside Team
// Topologies' lists. check-team.ts checks what the draft names against the venture (roles, people, workers, owned record
// types and routes, other teams). The draft goes to the write chain for operations/teams/<id>.json (route
// operations/teams/[id]).
import { MODES, TOPOLOGIES } from "../agents/teams.ts";
import { cli, drop, questions, schemaOf, slug, validate } from "./generate.ts";
import type { Team } from "../../records/types/records.d.ts";

export const record = "team";
const DERIVED = ["id", "interactions", "references"];
export const describe = () => ({ record, ask: questions(schemaOf(record)).filter((q: { field: string }) => !DERIVED.includes(q.field)),
  derived: { id: "from the name unless given", interactions: "none unless given", references: "skelton-pais-team-topologies unless given" } });

export function draft(a: Partial<Team>) {
  if (!a.name || !a.topology || !a.mission) return { ok: false, record, errors: ["a team needs a name, a topology and a mission"] };
  if (!(TOPOLOGIES as readonly string[]).includes(a.topology)) return { ok: false, record, errors: [`${a.topology} is not a team topology: ${TOPOLOGIES.join(", ")}`] };
  const odd = (a.interactions ?? []).filter((x) => !(MODES as readonly string[]).includes(x.mode));
  if (odd.length) return { ok: false, record, errors: [`${odd.map((x) => x.mode).join(", ")} is not an interaction mode: ${MODES.join(", ")}`] };
  const id = slug(a.id ?? a.name);
  const rec = drop({ id, name: a.name, topology: a.topology, mission: a.mission, owns: a.owns, lead: a.lead, members: a.members,
    interactions: a.interactions ?? [], references: a.references ?? ["skelton-pais-team-topologies"], note: a.note }) as Team;
  const v = validate(record, rec);
  return { ok: v.ok, record, route: `operations/teams/${id}`, draft: rec, errors: v.errors };
}

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli({ record, describe, draft });
