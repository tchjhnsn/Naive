// Migration connection-states (it package 0.2.0, EE-310): a connection's status is one of the four states of its
// node kind. Before, it/connections/<id>.json held planned, connected or disconnected. Now it holds declared,
// connected, failing or revoked, the words of packages/naive/src/engine/kinds/connection.ts.
//
//   1. planned becomes declared and disconnected becomes revoked. connected stays as it is.
//   2. A connection that names no status is left as it is: the schema's default is declared.
//   3. A connection whose status is already one of the four is left as it is, so a rerun writes nothing.
//   4. A connection whose status is any other word is escalated, never guessed: the record stays as it is and
//      fails its schema until someone sets one of the four.
//
// Every read and every change goes through ctx (packages/naive/src/engine/upgrades.ts), so this module holds no
// file I/O of its own: it is a pure function of the records ctx hands it.

import { STATUSES } from "../kinds/connection.ts";

/** The part of the upgrade context (packages/naive/src/engine/upgrades.ts) this migration uses. */
type Ctx = {
  records(folder: string): { path: string; value?: unknown; error?: string }[];
  write(rel: string, text: string, opts?: { activity?: string; note?: string; derived_from?: string[]; log?: boolean }): void;
  escalate(msg: string): void;
  note(msg: string): void;
};

export const id = "connection-states";
export const describe = "Renames a connection's planned status to declared and its disconnected status to revoked, the words of the connection kind (EE-310)";

const DIR = "it/connections";
/** The word each status before EE-310 becomes. */
export const RENAMED: Readonly<Record<string, string>> = { planned: "declared", disconnected: "revoked" };
const json = (x: unknown): string => JSON.stringify(x, null, 2) + "\n";

export function apply(_dir: string, ctx: Ctx) {
  let moved = 0;
  for (const { path: rel, value, error } of ctx.records(DIR)) {
    if (error !== undefined || !value || typeof value !== "object") { ctx.escalate(`${rel} does not parse (${error ?? "not an object"}); left as it is`); continue; }
    const record = value as Record<string, unknown>;
    const was = record["status"];
    if (was === undefined || (typeof was === "string" && (STATUSES as readonly string[]).includes(was))) continue;
    const now = typeof was === "string" ? RENAMED[was] : undefined;
    if (!now) { ctx.escalate(`${rel}: status ${JSON.stringify(was)} is not one of ${STATUSES.join(", ")}; set one of them (EE-310)`); continue; }
    ctx.write(rel, json({ ...record, status: now }), { note: `connection status ${was} is now ${now} (EE-310)` });
    moved++;
  }
  if (moved) ctx.note(`${moved} connection${moved === 1 ? "" : "s"} now name${moved === 1 ? "s" : ""} one of the connection kind's states`);
}
