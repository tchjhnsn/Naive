// Breaks check-fiscal-calendar on venture folders made here (EE-292). A venture with no fiscal calendar passes, the
// Steadfast example and an NVIDIA-style 52-53-week calendar pass, and each broken calendar fails naming its file and
// what is wrong: a schema error, a day its month never has, a quarter pattern on a fixed-date year. The command
// `naive fiscal` prints the NVIDIA venture's fiscal 2026 and the place a date holds in it.
//
//   node packages/naive/src/checks/check-fiscal-calendar-test.ts

import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const repo = new URL("../../../../", import.meta.url).pathname;
const CHECK = join(repo, "packages/naive/src/checks/check-fiscal-calendar.ts");
const FISCAL = join(repo, "packages/naive/src/engine/fiscal.ts");
let failed = 0;
const t = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "ok  " : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 600)}`}`); if (!ok) failed++; };
const tmp = mkdtempSync(join(tmpdir(), "check-fiscal-calendar-test-"));
const run = (script: string, args: string[]) => { const r = spawnSync(process.execPath, [script, ...args], { encoding: "utf8" }); return { status: r.status, out: r.stdout + r.stderr }; };

let n = 0;
/** A venture folder holding the given fiscal calendar, or none. */
function venture(calendar?: unknown): string {
  const dir = join(tmp, `v-${++n}`);
  mkdirSync(join(dir, "finance"), { recursive: true });
  writeFileSync(join(dir, "venture.json"), JSON.stringify({ id: `v-${n}`, name: `Venture ${n}`, phase: "discovery" }));
  if (calendar !== undefined) writeFileSync(join(dir, "finance/fiscal-calendar.json"), JSON.stringify(calendar));
  return dir;
}
const nvidia = { year_end: { kind: "52-53-week", month: 1, weekday: "sunday", rule: "last" }, year_named_by: "end", accounting_method: "accrual" };

try {
  const none = run(CHECK, [venture()]);
  t("a venture with no fiscal calendar passes", none.status === 0 && /0 fiscal calendars/.test(none.out), none);
  const steadfast = run(CHECK, [join(repo, "packages/naive/src/records/examples/coaching")]);
  t("the Steadfast example's calendar passes", steadfast.status === 0 && /1 fiscal calendar in 1 venture/.test(steadfast.out), steadfast);
  const nv = venture(nvidia);
  t("an NVIDIA-style 52-53-week calendar passes", run(CHECK, [nv]).status === 0, run(CHECK, [nv]));

  const cases: [string, unknown, RegExp][] = [
    ["a calendar with no accounting method fails its schema", { year_end: { kind: "fixed-date", month: 12, day: 31 } }, /finance\/fiscal-calendar\.json: schema .*accounting_method/],
    ["a weekday that is no weekday fails its schema", { ...nvidia, year_end: { ...nvidia.year_end, weekday: "sun" } }, /finance\/fiscal-calendar\.json: schema/],
    ["a fixed-date year with a quarter pattern fails", { year_end: { kind: "fixed-date", month: 6, day: 30 }, quarter_pattern: "4-4-5", accounting_method: "cash" }, /finance\/fiscal-calendar\.json: schema/],
    ["April 31 fails: April has no day 31", { year_end: { kind: "fixed-date", month: 4, day: 31 }, accounting_method: "cash" }, /month 4 has no day 31/],
    ["an accounting method that is not cash or accrual fails", { ...nvidia, accounting_method: "hybrid" }, /schema .*accounting_method/],
  ];
  for (const [name, cal, want] of cases) {
    const r = run(CHECK, [venture(cal)]);
    t(name, r.status === 1 && want.test(r.out), r);
  }

  const printed = run(FISCAL, [nv, "--year", "2026"]);
  t("naive fiscal prints NVIDIA's fiscal 2026 from 2025-01-27 to 2026-01-25 in four 13-week quarters", printed.status === 0 && /fiscal 2026 {2}2025-01-27 to 2026-01-25 {2}52 weeks/.test(printed.out) && /Q4 P 4 {2}2025-10-27 to 2026-01-25 {2}13 weeks/.test(printed.out), printed);
  const placed = run(FISCAL, [nv, "--date", "2026-01-26", "--json"]);
  const body = placed.status === 0 ? JSON.parse(placed.out) as { year: number; place: { year: number; period: number } } : null;
  t("naive fiscal --date 2026-01-26 places the day in fiscal 2027, period 1", body?.year === 2027 && body.place.period === 1, placed);
  const weeks = run(FISCAL, [nv, "--weeks53", "2015-2030"]);
  t("naive fiscal --weeks53 names fiscal 2016, 2021 and 2027", weeks.status === 0 && /2016, 2021, 2027/.test(weeks.out), weeks);
  const missing = run(FISCAL, [venture()]);
  t("naive fiscal on a venture with no calendar exits 2 and names the route to write", missing.status === 2 && /finance\/fiscal-calendar/.test(missing.out), missing);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("all passed");
