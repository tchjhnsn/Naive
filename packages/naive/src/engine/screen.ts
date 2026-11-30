// The guardrail screen on untrusted text (EE-259): run before text from outside the venture enters a record or an
// agent's prompt. The sites that call it are raw sources (router/raw-source.ts), signals read from a source that is not
// a folder (router/orchestration/signals.ts), the text a sync pull brings down (engine/sync.ts), site pages a site
// reader passes in (interfaces/harness/site.ts) and a migrated project's files (router/orchestration/migrate-venture.ts).
//
//   1. Code first: secret-shaped content (findSecrets in platform/redact.ts, less email addresses and long hex or base64
//      strings, which are personal data or hashes rather than credentials) quarantines the text, and it is never sent.
//   2. Then, with a person's judge consent (judge.send and judge.set_by), each chunk of the text, redacted, goes through
//      the judge seam with the three Nouls of packages/naive/src/core/guardrails.questions.json, one request per chunk.
//   3. A yes at or above the yes line quarantines the text; between the lines it passes and is listed for a quick look.
//
// Quarantine is never a silent drop: each site holds or refuses by its own path and says why, and a person decides.
// With no judge or no consent only step 1 runs, and the screen says so in its note.

import { SITE, readScreen, screenRequest } from "../core/guardrails.ts";
import { judge, JudgeWithheld } from "./caching.ts";
import { findSecrets, redact } from "../platform/redact.ts";

/** What the screen found in one text. by says who screened it: code alone, or code and the judge. */
export type Screen = { quarantined: boolean; reasons: string[]; unsure: string[]; by: "code" | "judge"; note?: string };
export type ScreenOptions = { site: string; topic: string; send?: boolean; cmd?: string | string[] };

/** Not credentials: an email address is personal data, and long hex or base64 strings are mostly hashes and ids. */
const NOT_SECRETS = new Set(["email", "hex", "base64"]);
/** How much text one judge request carries. */
export const CHUNK = 8000;
export const FALLBACK = "screened by code only, for secret-shaped content: prompt injection, instructions to the agent and off-topic text were not screened, because no judge answers or no person allowed judgments to leave the machine (judge.send with judge.set_by in naive.config.json)";

/** The kinds of secret-shaped content in a text, once each. Pure. */
export const secretKinds = (text: string): string[] => [...new Set(findSecrets(text).map((f) => f.kind).filter((k) => !NOT_SECRETS.has(k)))];

/** A text cut into chunks of at most CHUNK characters. Pure. */
export const chunks = (text: string): string[] => { const out: string[] = []; for (let i = 0; i < text.length; i += CHUNK) out.push(text.slice(i, i + CHUNK)); return out; };

/** The code half of the screen: secret-shaped content only. Pure. */
export function codeScreen(text: string): Screen {
  const kinds = secretKinds(text);
  return kinds.length ? { quarantined: true, reasons: [`secret-shaped content (${kinds.join(", ")})`], unsure: [], by: "code" } : { quarantined: false, reasons: [], unsure: [], by: "code" };
}

/** Screens one text. It never throws: a judge that fails leaves the code half and says so. dir is the venture, or null. */
export async function screenText(dir: string | null, text: string, o: ScreenOptions): Promise<Screen> {
  const code = codeScreen(text);
  if (code.quarantined || !text.trim()) return code;
  const flagged = new Set<string>(), unsure = new Set<string>();
  try {
    for (const c of chunks(text)) {
      const j = await judge(dir, screenRequest(redact(c), o.topic), { site: `${SITE}/${o.site}`, send: o.send, ...(o.cmd ? { cmd: o.cmd } : {}) });
      const r = readScreen(j.answers);
      r.flagged.forEach((x) => flagged.add(x));
      [...r.unsure, ...r.unanswered].forEach((x) => unsure.add(x));
    }
  } catch (e) {
    return { ...code, note: e instanceof JudgeWithheld ? FALLBACK : `screened by code only, for secret-shaped content: the judge failed (${e instanceof Error ? e.message : String(e)})` };
  }
  return { quarantined: flagged.size > 0, reasons: [...flagged], unsure: [...unsure].filter((x) => !flagged.has(x)), by: "judge" };
}

/** One line a person reads about a quarantine. Pure. */
export const quarantineWhy = (s: Screen): string => `the guardrail screen (${s.by === "judge" ? "the judge and code" : "code"}) found ${s.reasons.join(", ")}`;
