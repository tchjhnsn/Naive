// Record generator for a digital worker's memory (EE-277). The worker or a person names the worker and gives the
// entries, or one entry as text, source and by; the generator stamps each entry with now unless it has a time and
// refuses an entry with no source, since every memory cites where it came from. The draft goes to the write chain for
// operations/workers/<id>/memory.json (route operations/worker-memory/[id]), where only the worker itself and a person
// may write (rule worker-memory in packages/naive/src/engine/agents/reach.ts).
import { cli, questions, schemaOf, validate } from "./generate.ts";
import { now } from "../../platform/clock.ts";
import type { WorkerMemory } from "../../records/types/records.d.ts";

export const record = "worker-memory";
export const describe = () => ({ record, ask: questions(schemaOf(record)), derived: { "entries[].at": "now unless given" } });

type Entry = WorkerMemory["entries"][number];

export function draft(a: Partial<WorkerMemory> & { text?: string; source?: string; by?: string; at?: string }) {
  if (!a.worker) return { ok: false, record, errors: ["a memory names the worker it belongs to"] };
  const stamp = a.at ?? now().toISOString();
  const given: Partial<Entry>[] = a.entries ?? (a.text ? [{ text: a.text, source: a.source, by: a.by ?? a.worker }] : []);
  const unsourced = given.filter((e) => !e.source?.trim());
  if (unsourced.length) return { ok: false, record, errors: [`${unsourced.length} entr${unsourced.length === 1 ? "y has" : "ies have"} no source: every memory cites where it came from`] };
  const rec: WorkerMemory = { worker: a.worker, entries: given.map((e) => ({ at: e.at ?? stamp, by: e.by ?? a.worker as string, text: e.text ?? "", source: e.source as string })) };
  const v = validate(record, rec);
  return { ok: v.ok, record, route: `operations/worker-memory/${a.worker}`, draft: rec, errors: v.errors };
}

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli({ record, describe, draft });
