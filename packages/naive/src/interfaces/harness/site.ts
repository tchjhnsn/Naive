#!/usr/bin/env node
// Site presence, end to end (EE-062): read a venture's website, have a judge say which pages say what,
// and score how present the venture's public records are, weighed by who the site must speak to now.
// The reading and the judging are the app's commands, never named here (EE-041); the scoring is Naive's:
//
//   NAIVE_SITE_CMD    reads a site, run as <cmd> <url> --pages <n>, and prints { site, via, pages }
//   NAIVE_JUDGE_CMD   a judge that answers the Jev protocol
//
// Without a judge the scoring falls back to the matrix's keywords and says so.
//
//   node packages/naive/src/interfaces/harness/site.ts <url> [--venture <dir>] [--raising] [--hiring] [--contributors] [--pages 10] [--json]

import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { judgeCommand } from "../../engine/caching.ts";
import { quarantineWhy, screenText } from "../../engine/screen.ts";
import { envCommand, hostHook, isHosted, missingHook } from "../../core/runtime.ts";
import { ventureFile } from "../../core/venture-paths.ts";
import { writeRecord, programWriter } from "../../store/record-write.ts";
import { factsOf, icpOf, request, score, PRESENCE, type Site } from "../../functions/marketing-and-sales/marketing/site/presence.ts";
import { wallClock } from "../../platform/clock.ts";

/** A command's answer: its exit code and what it printed. */
type Out = { code: number | null, out: string, err: string };
/** A host's command hook (core/runtime.mjs CommandHook). */
type Hook = (args: string[], input?: string) => { status: number | null, stdout: string, stderr: string } | Promise<{ status: number | null, stdout: string, stderr: string }>;

// A host's hook stands in for a command (hosted only): the same arguments and input, the same answer.
const runHook = async (hook: Hook, args: string[], input?: string): Promise<Out> => { const r = await hook(args, input ?? ""); return { code: r.status, out: r.stdout, err: r.stderr }; };
const run = (cmd: string[], args: string[], input?: string): Promise<Out> => new Promise((resolve) => {
  const p = spawn(cmd[0], [...cmd.slice(1), ...args], { stdio: ["pipe", "pipe", "pipe"] });
  let out = "", err = "";
  p.stdout.on("data", (d: Buffer) => (out += d)); p.stderr.on("data", (d: Buffer) => (err += d));
  p.on("close", (code) => resolve({ code, out, err }));
  p.stdin.end(input ?? "");
});

/** Read, judge and score one site. Returns the presence result; writes it into the venture if given. */
export async function scan(url: string, { venture = null, flags = {}, pages = 10, log = () => {} }: { venture?: string | null, flags?: Record<string, boolean>, pages?: number, log?: (m: string) => void } = {}) {
  const t0 = wallClock();
  const siteHook = hostHook("site");
  if (isHosted() && !siteHook) throw missingHook("reading a site", "site");
  const reader = judgeCommand(envCommand("NAIVE_SITE_CMD"));
  if (!siteHook && !reader) throw new Error("no site reader: set NAIVE_SITE_CMD to the app's command that reads a site");
  const r = siteHook ? await runHook(siteHook, [url, "--pages", String(pages)]) : await run(reader ?? [], [url, "--pages", String(pages)]);
  if (r.code !== 0) throw new Error(`could not read ${url}: ${r.err.trim() || `exit ${r.code}`}`);
  const site = JSON.parse(r.out) as Site;
  log(`read ${site.pages.filter((p) => !p.error).length} pages of ${site.site} via ${site.via} in ${wallClock() - t0} ms`);
  // Guardrail hook (engine/screen.ts, EE-259): every page is untrusted text. A page the screen quarantines is marked
  // with why, which the scoring counts as not read, so its words reach neither the judge's request nor the record.
  let noted = false;
  for (const p of site.pages) {
    if (p.error || !p.text) continue;
    const sc = await screenText(venture, `${p.title ?? ""}\n\n${p.text}`, { site: "site-pages", topic: `a public page of ${site.site}, the venture's own website` });
    if (sc.note && !noted) { log(sc.note); noted = true; }
    if (sc.quarantined) { p.error = `quarantined: ${quarantineWhy(sc)}; a person reads the page before it is scored`; log(`${p.path}: ${p.error}`); }
  }
  const icp = icpOf(venture, site);
  let answers: Record<string, { noul?: number } | undefined> | null = null;
  const judgeHook = hostHook("judge");
  const judge = judgeCommand(envCommand("NAIVE_JUDGE_CMD"));
  if (judgeHook || judge) {
    const j = judgeHook ? await runHook(judgeHook, [], JSON.stringify(request(site, icp))) : await run(judge ?? [], [], JSON.stringify(request(site, icp)));
    if (j.code === 0) { const a = JSON.parse(j.out) as { answers: Record<string, { noul?: number } | undefined>, ms: number }; answers = a.answers; log(`Jev answered ${Object.keys(answers).length} typed questions in ${a.ms} ms`); }
    else log(`Jev failed (${j.err.trim().slice(0, 200)}); judging by keywords instead`);
  } else log("no judge (NAIVE_JUDGE_CMD): judging by keywords, which is rougher");
  const facts = factsOf(venture, flags);
  const result = score(site, { answers, facts, icp, venture: venture ? JSON.parse(readFileSync(join(venture, "venture.json"), "utf8")).id : null });
  if (venture) writeRecord(venture, PRESENCE, result, { agent: programWriter("naive-site-presence", "harness"), activity: existsSync(ventureFile(venture, PRESENCE)) ? "write" : "create", note: `scored the site presence of ${result.site} (${result.judged_by})` });
  return result;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const url = process.argv[2];
  const opt = (n: string): string | null => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : null; };
  const has = (n: string): boolean => process.argv.includes(`--${n}`);
  if (!url || url.startsWith("--")) { console.error("usage: node packages/naive/src/interfaces/harness/site.ts <url> [--venture <dir>] [--raising] [--hiring] [--contributors] [--pages 10] [--json]"); process.exit(2); }
  const flags = Object.fromEntries(["raising", "hiring", "contributors"].filter(has).map((k) => [k, true]));
  scan(url, { venture: opt("venture"), flags, pages: Number(opt("pages") ?? 10), log: (m: string) => console.error(m) }).then((r) => {
    if (has("json")) return console.log(JSON.stringify(r, null, 2));
    console.log(`${r.site}: site presence ${r.score}/100 (${r.judged_by})`);
    console.log(`Customers: ${r.icp.types.map((t: { label: string, p?: number | null }) => `${t.label}${t.p != null ? ` ${t.p}` : ""}`).join(", ")}; ICP from ${r.icp.cite}`);
    for (const n of r.sitemap) console.log(`  ${n.ghost ? "+" : " "} ${n.path.padEnd(28)} ${n.type.padEnd(9)} ${n.rating == null ? (n.read ? "-" : "not read") : n.rating}${n.missing.length ? `  missing: ${n.missing.join(", ")}` : ""}`);
    console.log(`By audience: ${Object.entries(r.audiences).map(([k, v]) => `${k} ${v.score}${v.weight >= 0.5 ? "" : " (not a priority)"}`).join(", ")}`);
    for (const x of r.items) console.log(`${x.score === 1 ? "ok  " : x.score ? "low " : "miss"} ${x.label.padEnd(28)} ${x.note}`);
    console.log(`Fix first: ${r.fix_first.join(", ") || "nothing"}`);
  }, (e: Error) => { console.error(e.message); process.exit(1); });
}
