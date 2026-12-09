// Kits' listeners (signal library design, build item 13): a venture that lists a kit in naive.config.json kits hears
// that kit's listeners. The merge order is packages, kits, frames, naive.config.json: a kit's listener replaces a
// package's of the same id, naive.config.json replaces any, and listeners_off turns one off. A listed kit that is not
// installed is reported, a kit listener that does not match listener.schema.json is reported, and one that projects
// to a route its boundary does not declare in writes is left out and reported. The same merge runs through the plain
// listenersOf, through listenersOfEffect over the disk and over MemoryFs, and check-signals checks installed kits.
//
//   node packages/naive/src/checks/signals-kits-test.ts

import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Effect, Layer } from "effect";
import { NaiveConfigFile } from "../core/effect/config.ts";
import { MemoryFs, NodeFs } from "../core/effect/fs.ts";
import { checkKits, checkPackages, checkVenture } from "./check-signals.ts";
import { listenersOf, listenersOfEffect } from "../engine/signals.ts";
import type { Merged } from "../engine/signals.ts";

const repo = new URL("../../../../", import.meta.url).pathname;
let failed = 0;
const expect = (name: string, ok: boolean, detail = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${detail}`}`); if (!ok) failed++; };
const show = (r: unknown): string => String(JSON.stringify(r)).slice(0, 900);

delete process.env.NAIVE_KITS; // the test names its own kits folder
const tmp = mkdtempSync(join(tmpdir(), "signals-kits-test-"));
const root = join(tmp, "kits");
const venture = join(tmp, "venture");
const write = (f: string, v: unknown) => { mkdirSync(join(f, ".."), { recursive: true }); writeFileSync(f, `${JSON.stringify(v, null, 2)}\n`); };

const funding = (id: string, extra: object = {}) => ({ id, hears: "competitor-funding@^1", then: "propose", consumer: { decision: id }, ...extra });
const watch = {
  name: "rival-watch", title: "Rival watch", purpose: "Hears competitor funding more closely", extends: { package: "competitors" }, use_model: [], status: "experimental",
  boundary: { reads: ["competitors/**"], writes: ["competitors/**"], use_model: [] },
  listeners: [
    // Replaces the competitors package's listener of the same id, with a looser rating.
    { id: "track-competitors", hears: "competitor-funding@^1", consumer: { route: "competitors/[id]/signals" }, criterion: { rating: { reliability: "B", credibility: 2 } }, then: "project" },
    funding("kit-funding-watch"),
    funding("kit-off"),
    funding("config-wins"),
    // Projects outside the kit's boundary: left out and reported.
    { id: "outside", hears: "competitor-funding@^1", consumer: { route: "foundation/problem" }, then: "project" },
    // Not a listener: no hears.
    { id: "broken", then: "propose", consumer: { decision: "broken" } },
  ],
};
const echo = { ...watch, name: "rival-echo", title: "Rival echo", listeners: [funding("kit-funding-watch")] };
write(join(root, "rival-watch/kit.json"), watch);
write(join(root, "rival-echo/kit.json"), echo);
const config = { kits: ["rival-watch", "rival-echo", "ghost"], listeners: [funding("config-wins")], listeners_off: ["kit-off"] };
write(join(venture, "venture.json"), { id: "venture", name: "Venture", phase: "discovery" });
write(join(venture, "naive.config.json"), config);

const ids = (r: { listeners: Merged[] }) => r.listeners.map((l) => `${l.id}:${l.from}`);
const has = (r: { problems: string[] }, re: RegExp) => r.problems.some((p) => re.test(p));

function merged(label: string, r: { listeners: Merged[]; problems: string[] }) {
  const byId = new Map(r.listeners.map((l) => [l.id, l]));
  const track = byId.get("track-competitors");
  expect(`${label}: a kit's listener replaces the package's of the same id`, track?.from === "kit rival-watch" && track.criterion?.rating?.reliability === "B", show(track));
  expect(`${label}: the package's other listeners stay`, byId.get("name-competitors")?.from === "package competitors", show(ids(r)));
  expect(`${label}: a kit's own listener joins the merge`, byId.get("kit-funding-watch")?.from === "kit rival-watch", show(ids(r)));
  expect(`${label}: a second kit with the same id is reported and the first kit's is kept`, has(r, /listener kit-funding-watch comes from kit rival-watch and kit rival-echo; kit rival-watch's is used/), show(r.problems));
  expect(`${label}: naive.config.json replaces a kit's listener`, byId.get("config-wins")?.from === "naive.config.json", show(byId.get("config-wins")));
  expect(`${label}: listeners_off turns a kit's listener off`, !byId.has("kit-off") && !has(r, /listeners_off names kit-off/), show(r.problems));
  expect(`${label}: a listed kit that is not installed is reported`, has(r, /^kit ghost is listed in naive\.config\.json kits but is not installed/), show(r.problems));
  expect(`${label}: a listener projecting outside the kit's boundary is left out and reported`, !byId.has("outside") && has(r, /^kit rival-watch: listener outside projects to foundation\/problem, which its boundary does not declare in writes/), show(r.problems));
  expect(`${label}: a kit listener that is not a listener is reported`, !byId.has("broken") && has(r, /^kit rival-watch: listener 6 does not match listener\.schema\.json/), show(r.problems));
}

const plain = listenersOf(venture, root);
merged("listenersOf", plain);

const onDisk = await Effect.runPromise(listenersOfEffect(venture, root).pipe(Effect.provide(Layer.provideMerge(NaiveConfigFile, NodeFs))));
merged("listenersOfEffect on disk", onDisk);
expect("the plain adapter and the Effect read give the same merge", JSON.stringify(plain) === JSON.stringify(onDisk), show({ plain: ids(plain), onDisk: ids(onDisk) }));

const mem = "/memory-venture";
const memRoot = "/memory-kits";
const memLayer = Layer.provideMerge(NaiveConfigFile, MemoryFs({
  [`${mem}/naive.config.json`]: JSON.stringify(config),
  [`${memRoot}/rival-watch/kit.json`]: JSON.stringify(watch),
  [`${memRoot}/rival-echo/kit.json`]: JSON.stringify(echo),
}));
merged("listenersOfEffect over MemoryFs", await Effect.runPromise(listenersOfEffect(mem, memRoot).pipe(Effect.provide(memLayer))));

const badLayer = Layer.provideMerge(NaiveConfigFile, MemoryFs({ [`${mem}/naive.config.json`]: JSON.stringify({ kits: ["torn"] }), [`${memRoot}/torn/kit.json`]: "{ not json" }));
const torn = await Effect.runPromise(listenersOfEffect(mem, memRoot).pipe(Effect.provide(badLayer)));
expect("a kit.json that is not JSON is reported, not thrown", has(torn, /^kit torn: .*kit\.json is not valid JSON/), show(torn.problems));

const none = listenersOf(venture, undefined);
expect("with no NAIVE_KITS every listed kit is not installed", ["rival-watch", "rival-echo", "ghost"].every((n) => has(none, new RegExp(`^kit ${n} is listed`))) && none.listeners.find((l) => l.id === "track-competitors")?.from === "package competitors", show(none));

// check-signals: the venture's merge problems are errors, and installed kits are checked like packages.
const naive = checkPackages().types_loaded;
process.env.NAIVE_KITS = root; // checkVenture reads the kits where the pull does, from NAIVE_KITS
const v = await checkVenture(venture, "venture", naive);
delete process.env.NAIVE_KITS;
expect("check-signals reports a venture's kit problems as errors", v.errors.some((e) => /kit ghost is listed/.test(e)) && v.errors.some((e) => /listener outside projects to foundation\/problem/.test(e)), show(v.errors));
const k = await Effect.runPromise(checkKits(naive, root).pipe(Effect.provide(NodeFs)));
expect("checkKits reports the boundary and the schema problems", k.errors.some((e) => /listener outside projects/.test(e)) && k.errors.some((e) => /listener 6 does not match/.test(e)), show(k.errors));
expect("checkKits reports a listener id two kits define", k.errors.some((e) => /kit rival-watch: listener kit-funding-watch is also defined by kit rival-echo|kit rival-echo: listener kit-funding-watch is also defined by kit rival-watch/.test(e)), show(k.errors));
expect("checkKits checks each kit listener against Naive's types", k.listeners === 5 && !k.errors.some((e) => /hears .* which no type checked resolves/.test(e)), show(k));
const noKits = await Effect.runPromise(checkKits(naive, undefined).pipe(Effect.provide(NodeFs)));
expect("checkKits checks nothing without NAIVE_KITS", noKits.listeners === 0 && !noKits.errors.length, show(noKits));
const cli = spawnSync(process.execPath, [join(repo, "packages/naive/src/checks/check-signals.ts"), "--json"], { encoding: "utf8", env: { ...process.env, NAIVE_KITS: root } });
const out = JSON.parse(cli.stdout || "{}") as { ok?: boolean; errors?: string[] };
expect("node check-signals.ts with NAIVE_KITS set checks the installed kits", cli.status === 1 && out.ok === false && (out.errors ?? []).some((e) => /kit rival-watch: listener outside projects/.test(e)), `${cli.status} ${cli.stderr.slice(0, 300)} ${show(out.errors)}`);

rmSync(tmp, { recursive: true, force: true });
console.log(failed ? `\n${failed} failed` : "\nall passed");
process.exit(failed ? 1 : 0);
