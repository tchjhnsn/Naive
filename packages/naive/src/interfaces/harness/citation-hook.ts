#!/usr/bin/env node
// The citation hook (EE-260): a harness hook that checks an agent's answer that cites records, after the agent stops.
// It reads the hook's input on stdin, takes the agent's last answer (last_assistant_message when the harness gives it,
// else the last assistant message in transcript_path), finds every quote and Source line in the fetch-first answer
// format (packages/naive/src/engine/citations.ts), and runs the code check and then the support check through the
// judge seam. It prints each claim that is not supported, and says so when the support check was not asked.
//
//   node packages/naive/src/interfaces/harness/citation-hook.ts [--venture <dir>] [--block]
//
// The venture is --venture, else NAIVE_VENTURE, else the hook's cwd. With --block, a claim that is not supported stops
// the agent from finishing (exit 2, the reason on stderr) unless the harness says this stop already follows a hook
// (stop_hook_active); without it, the hook reports on stderr and exits 0. An answer that cites nothing passes silently.
// The harness adapter names the hook (packages/naive/src/interfaces/adapters/<harness>.json, hooks); a venture installs
// it in the harness's own settings, as packages/naive/src/interfaces/README.md says.

import { existsSync, readFileSync } from "node:fs";
import { checkCitations, parseCited, problems } from "../../engine/citations.ts";

type HookInput = { cwd?: string; transcript_path?: string; last_assistant_message?: string; stop_hook_active?: boolean };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** The text of the last assistant message in a transcript, one JSON object a line. Pure given the text. */
export function lastAnswer(transcript: string): string {
  let last = "";
  for (const line of transcript.split("\n")) {
    if (!line.trim()) continue;
    let e: unknown;
    try { e = JSON.parse(line); } catch { continue; }
    if (!isObj(e) || e.type !== "assistant" || !isObj(e.message)) continue;
    const content = e.message.content;
    const text = typeof content === "string" ? content
      : Array.isArray(content) ? content.filter((c) => isObj(c) && c.type === "text" && typeof c.text === "string").map((c) => (c as { text: string }).text).join("\n") : "";
    if (text.trim()) last = text;
  }
  return last;
}

/** What the hook says about one answer, and its exit code. */
export async function review(input: HookInput, { venture, block = false, judge }: { venture?: string; block?: boolean; judge?: { cmd?: string | string[]; send?: boolean } } = {}):
  Promise<{ code: 0 | 2; lines: string[] }> {
  const text = input.last_assistant_message ?? (input.transcript_path && existsSync(input.transcript_path) ? lastAnswer(readFileSync(input.transcript_path, "utf8")) : "");
  const cited = parseCited(text);
  if (!cited.length) return { code: 0, lines: [] };
  const dir = venture ?? process.env.NAIVE_VENTURE ?? input.cwd ?? process.cwd();
  const { results, support } = await checkCitations(dir, cited, judge);
  const found = problems(results);
  const lines = [...found.map((l) => `naive citation check: ${l}`), ...(support.asked ? [] : [`naive citation check: only the code check ran; ${support.why}`])];
  if (!found.length) lines.push(`naive citation check: ${cited.length} cited claim(s), none failed`);
  return { code: block && found.length && !input.stop_hook_active ? 2 : 0, lines };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2);
  const i = argv.indexOf("--venture");
  let raw = "";
  for await (const c of process.stdin) raw += c;
  let input: HookInput = {};
  try { const v: unknown = JSON.parse(raw || "{}"); if (isObj(v)) input = v as HookInput; } catch { /* not JSON: nothing to check */ }
  const r = await review(input, { ...(i >= 0 && argv[i + 1] ? { venture: argv[i + 1] } : {}), block: argv.includes("--block") });
  if (r.lines.length) console.error(r.lines.join("\n"));
  process.exit(r.code);
}
