// Worker tokens: how the HTTP API knows which digital worker is calling (docs/design/AGENT_STACK_2026-12-01.md,
// build step 1, gap 2). Before them the API took the acting role from the x-mentura-actor header, which the caller
// sets, so any process could claim any role. A token is issued by a person to one active worker, held by whatever
// runs the worker (a harness's credential store, a sandbox gateway), and sent as `Authorization: Bearer <token>`.
// The API looks it up and acts as the worker it names, so the provenance line names the worker the token was issued
// to and not a name the caller chose.
//
// What is kept: only the sha256 of each token, in <venture>/.naive/worker-tokens.json with mode 0600, never the token.
// `.naive/` is never synced and no route serves it. The token is shown once, when it is issued.
//
//   issueToken(dir, worker, { by, expires })   the token, once, and its entry; the caller checks the worker is active
//   revokeTokens(dir, { worker } | { id }, by) the entries it revoked
//   listTokens(dir)                           every entry, without its hash
//   tokenWorker(dir, token, now)              { ok, worker, id } or { ok: false, error } for a token the API was sent
//   parseBearer(header)                       the token in an Authorization header, or null
//
// A token answers for a worker only while the token is not revoked, has not passed its expiry and the worker's record
// says active and unexpired (workerLive), so a token outlives neither its worker nor its deployment. Who may issue one,
// a person, is the CLI's rule (naive workers token in packages/naive/src/engine/agents/workers.ts), since this file is
// the record store's and knows no roles. The token is a bearer secret: whoever holds it acts as the worker.

import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { ventureFile } from "../core/venture-paths.ts";
import { nowIso } from "./clock.ts";

/** Where a venture keeps the hashes of its worker tokens. */
export const TOKENS = ".naive/worker-tokens.json";
/** Every token starts with this, so a secret scanner and the redactor can name it. */
export const PREFIX = "nwt_";
/** The whole of a worker token: the prefix and 43 base64url characters (redact.ts finds one inside text). */
export const TOKEN_PATTERN = /^nwt_[A-Za-z0-9_-]{43}$/;

export type TokenEntry = {
  /** The first 12 hex characters of the hash: what a person names to revoke one, never enough to use it. */
  id: string;
  /** The sha256 of the token, hex. */
  hash: string;
  worker: string;
  issued_at: string;
  issued_by: string;
  /** When it stops answering, the worker's own expiry when it has one; null for none. */
  expires: string | null;
  revoked_at?: string;
  revoked_by?: string;
};
export type TokenStore = { tokens: TokenEntry[] };
export type Lookup = { ok: true; worker: string; id: string } | { ok: false; error: string };

/** The sha256 of a token, hex. */
export const hashToken = (token: string): string => createHash("sha256").update(token).digest("hex");

/** A new token: the prefix and 32 random bytes in base64url. */
export const newToken = (): string => PREFIX + randomBytes(32).toString("base64url");

/** The token an Authorization header carries, or null when it carries none. */
export function parseBearer(header: string | string[] | undefined): string | null {
  const v = Array.isArray(header) ? header[0] : header;
  const m = typeof v === "string" ? /^\s*Bearer\s+(\S+)\s*$/i.exec(v) : null;
  return m ? m[1] : null;
}

const sameHash = (a: string, b: string): boolean => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** Which entry a token is, and whether it still answers at `now`. Pure. */
export function lookup(store: TokenStore, token: string, now: string): Lookup {
  if (!TOKEN_PATTERN.test(token)) return { ok: false, error: "the bearer token is not a worker token" };
  const hash = hashToken(token);
  const e = store.tokens.find((t) => sameHash(t.hash, hash));
  if (!e) return { ok: false, error: "the bearer token was not issued in this venture" };
  if (e.revoked_at) return { ok: false, error: `token ${e.id} for ${e.worker} was revoked at ${e.revoked_at}` };
  if (e.expires && Date.parse(e.expires) <= Date.parse(now)) return { ok: false, error: `token ${e.id} for ${e.worker} expired at ${e.expires}` };
  return { ok: true, worker: e.worker, id: e.id };
}

/** Marks the entries a selector names revoked at `at` by `by`, leaving revoked ones as they were. Pure. */
export function revokePlan(store: TokenStore, sel: { worker?: string; id?: string }, by: string, at: string): { store: TokenStore; revoked: TokenEntry[] } {
  const revoked: TokenEntry[] = [];
  const tokens = store.tokens.map((t) => {
    if (t.revoked_at || !((sel.worker && t.worker === sel.worker) || (sel.id && t.id === sel.id))) return t;
    const r = { ...t, revoked_at: at, revoked_by: by };
    revoked.push(r);
    return r;
  });
  return { store: { tokens }, revoked };
}

/** The venture's token store; an empty one when there is none. */
export function readTokens(dir: string): TokenStore {
  const file = join(dir, TOKENS);
  if (!existsSync(file)) return { tokens: [] };
  const v: unknown = JSON.parse(readFileSync(file, "utf8"));
  return v && typeof v === "object" && Array.isArray((v as TokenStore).tokens) ? (v as TokenStore) : { tokens: [] };
}

function writeTokens(dir: string, store: TokenStore): void {
  const file = join(dir, TOKENS);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(store, null, 2) + "\n", { mode: 0o600 });
  chmodSync(file, 0o600);
}

/** Issues a token to a worker and keeps its hash. The token is returned once and stored nowhere. */
export function issueToken(dir: string, worker: string, opts: { by: string; expires?: string | null; at?: string }): { token: string; entry: TokenEntry } {
  const token = newToken();
  const hash = hashToken(token);
  const entry: TokenEntry = { id: hash.slice(0, 12), hash, worker, issued_at: opts.at ?? nowIso(), issued_by: opts.by, expires: opts.expires ?? null };
  const store = readTokens(dir);
  writeTokens(dir, { tokens: [...store.tokens, entry] });
  return { token, entry };
}

/** Revokes every live token of a worker, or the one token an id names. */
export function revokeTokens(dir: string, sel: { worker?: string; id?: string }, by: string, at?: string): TokenEntry[] {
  const { store, revoked } = revokePlan(readTokens(dir), sel, by, at ?? nowIso());
  if (revoked.length) writeTokens(dir, store);
  return revoked;
}

/** Every entry, without its hash. */
export const listTokens = (dir: string): Omit<TokenEntry, "hash">[] => readTokens(dir).tokens.map(({ hash: _hash, ...rest }) => rest);

/** Whether a worker's record says it is active and not past its expiry at `now`, and why not. */
export function workerLive(dir: string, worker: string, now: string): string | null {
  const file = ventureFile(dir, `operations/workers/${worker}.json`);
  if (!existsSync(file)) return `${worker} has no worker record`;
  const rec = JSON.parse(readFileSync(file, "utf8")) as { id?: string; status?: string; expires?: string | null };
  if (rec.id !== worker) return `${worker}'s record names ${rec.id}`;
  if (rec.status !== "active") return `${worker} is ${rec.status}`;
  if (rec.expires && Date.parse(rec.expires) <= Date.parse(now)) return `${worker} expired at ${rec.expires}`;
  return null;
}

/** The worker a token the API was sent acts as, or why it acts as none. */
export function tokenWorker(dir: string, token: string, now: string = nowIso()): Lookup {
  const found = lookup(readTokens(dir), token, now);
  if (!found.ok) return found;
  const dead = workerLive(dir, found.worker, now);
  return dead ? { ok: false, error: `token ${found.id} no longer answers: ${dead}` } : found;
}
