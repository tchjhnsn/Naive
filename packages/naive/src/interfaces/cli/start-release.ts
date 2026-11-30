#!/usr/bin/env node
// naive start (I-17, C-12): serves a venture's release read-only over local HTTP. No router: it reads
// <venture>/.release/ and nothing else (packages/naive/src/engine/release-read.ts), as a CDN serves a static shell. It
// reads the manifest on each request, so an item added with build-release --add shows at once (C-18).
// It listens on 127.0.0.1 only. /card.svg is the release card drawn by packages/naive/src/engine/release-card.ts.
//
//   node packages/naive/src/interfaces/cli/start-release.ts <venture dir> [--port n]     serve; --port 0 picks a free port (default 4330)
//   node packages/naive/src/interfaces/cli/start-release.ts <venture dir> --get <path>   answer one path and exit, without a server
//
// The answer to a path is { status, type, body }:
//   /                    the release index: venture, phase, release id, routes in the release, holes
//   /release.json        the manifest;  /card.json  the release card's data (P-25, O-7)
//   /records/<file>      one frozen record, as it was when it was confirmed
//   /<route>             a route as the release holds it: a frozen record, a collection's frozen items,
//                        a frozen command answer (H-4), or a hole that names where to read it live.
//                        An item the release does not hold answers 404 with the items it does and the
//                        command that adds it without rebuilding the rest (C-18, N-10).
// Any method other than GET or HEAD answers 405: a release is read-only.

import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { ventureFile } from "../../core/venture-paths.ts";
import { svg, type Card } from "../../engine/release-card.ts";
import { CARD, frozenText, readRelease, type ReleaseManifest, type ReleaseRecord } from "../../engine/release-read.ts";

const parse = (file: string, text: string | null): unknown => text === null ? null : file.endsWith(".json") ? JSON.parse(text) : text;
const json = (status: number, body: unknown) => ({ status, type: "application/json; charset=utf-8", body: JSON.stringify(body, null, 2) + "\n" });

/** The index a reader starts from. */
function index(m: ReleaseManifest) {
  return { release: m.release, venture: m.venture, name: m.name, phase: m.phase, built_at: m.built_at, now: m.now,
    routes: m.routes.filter((r) => r.in === "release").map((r) => r.route),
    holes: m.holes.map((h) => ({ kind: h.kind, route: h.route, name: h.name, why: h.why })),
    card: "/card.json", manifest: "/release.json",
    note: "A release is read-only. Holes stay live: read them in the venture through the router." };
}

/** What a route holds in a release: { status, body }. Matches a concrete route (product/kettle) to its entry. */
function resolveRoute(dir: string, m: ReleaseManifest, route: string) {
  route = route.replace(/^\/+|\/+$/g, "");
  const exact = m.routes.find((r) => r.route === route);
  const entry = exact ?? m.routes.find((r) => r.route.endsWith("/[id]") && route.startsWith(r.route.slice(0, -4)) && !route.slice(r.route.length - 4).includes("/"));
  if (!entry) return { status: 404, body: { error: `no route ${route} in release ${m.release}` } };
  const id = exact ? null : route.slice(entry.route.length - 4);
  const holes = m.holes.filter((h) => h.route === route || h.route_template === entry.route);
  // A decision is also found by its id (decisions/founding-team), whatever its file is called.
  const own = holes.find((h) => (h.route === route || (h.kind === "decision" && `decisions/${h.name}` === route)) && h.kind !== "attribute");
  if (entry.in === "hole") return { status: 200, body: { route, hole: true, kind: own?.kind ?? entry.kind, why: own?.why ?? entry.why, live: own?.live ?? entry.live ?? null, ...(own ? {} : { holes }) } };
  if (entry.in === "left out") return { status: 404, body: { route, left_out: true, why: entry.why } };
  if (entry.kind === "command") {
    const out = m.commands?.[entry.route];
    return out === undefined ? { status: 404, body: { route, empty: true, why: entry.why ?? "not in this release" } } : { status: 200, body: { route, frozen: true, built_from: out.built_from, result: out.result } };
  }
  const recs = m.records.filter((r) => r.route_template === entry.route);
  const fieldHoles = (r: ReleaseRecord) => m.holes.filter((h) => h.kind === "attribute" && h.file === r.file).map((h) => h.field);
  const one = (r: ReleaseRecord) => ({ file: r.file, as_of: r.as_of, confirmed_by: r.confirmed_by, ...(fieldHoles(r).length ? { live_fields: fieldHoles(r) } : {}), record: parse(r.file, frozenText(dir, r.file)) });
  if (entry.collection === "list") {
    const items = m.records.filter((r) => r.route_template === `${entry.route}/[id]`);
    return { status: 200, body: { route, items: Object.fromEntries(items.map((r) => [r.id, one(r)])), holes } };
  }
  if (entry.collection === "item") {
    const hit = recs.find((r) => r.id === id);
    if (own) return { status: 200, body: { route, hole: true, kind: own.kind, why: own.why, live: own.live ?? null } };
    if (!hit) return { status: 404, body: { route, not_in_release: true, release: m.release, items: recs.map((r) => r.id), ...(holes.length ? { live_items: holes.filter((h) => h.kind !== "attribute").map((h) => h.name) } : {}),
      note: `${route} was not known when release ${m.release} was built`, add: `node packages/naive/src/router/orchestration/build-release.ts <venture dir> --add ${route}` } };
    return { status: 200, body: { route, ...one(hit) } };
  }
  if (!recs.length) return { status: 404, body: { route, empty: true, why: entry.why ?? "no confirmed record when the release was built" } };
  return { status: 200, body: { route, ...(recs.length === 1 ? one(recs[0]) : { records: recs.map(one) }) } };
}

/**
 * Answers one request against a venture's release. draw, when given, turns the card's data into an
 * image (the interface's job, O-7): draw(card) -> SVG text.
 */
/** One answer: an HTTP status, a content type and the body, with allow on a 405. */
type Answer = { status: number, type: string, body: string, allow?: string };

function answer(dir: string, method: string, path: string, { draw }: { draw?: (_card: Card) => string } = {}): Answer {
  if (method !== "GET" && method !== "HEAD") return { ...json(405, { error: "a release is read-only: only GET and HEAD" }), allow: "GET, HEAD" };
  const m = readRelease(dir);
  if (!m) return json(503, { error: `no release in ${dir}: run node packages/naive/src/router/orchestration/build-release.ts ${dir} first` });
  const p = decodeURIComponent(path.split("?")[0]);
  if (p.split("/").includes("..")) return json(400, { error: "no .. in a release path" });
  if (p === "/" || p === "") return json(200, index(m));
  if (p === "/release.json") return json(200, m);
  if (p === "/card.json") return existsSync(ventureFile(dir, CARD)) ? json(200, JSON.parse(readFileSync(ventureFile(dir, CARD), "utf8"))) : json(404, { error: "this release has no card" });
  if (p === "/card.svg") {
    if (!draw) return json(404, { error: "no card drawing here" });
    return { status: 200, type: "image/svg+xml; charset=utf-8", body: draw(JSON.parse(readFileSync(ventureFile(dir, CARD), "utf8"))) };
  }
  if (p.startsWith("/records/")) {
    const file = p.slice("/records/".length);
    const r = m.records.find((x) => x.file === file);
    const text = r ? frozenText(dir, file) : null;
    if (text === null) return json(404, { error: `${file} is not in release ${m.release}` });
    return { status: 200, type: file.endsWith(".json") ? "application/json; charset=utf-8" : "text/markdown; charset=utf-8", body: text };
  }
  const r = resolveRoute(dir, m, p);
  return json(r.status, r.body);
}

const args = process.argv.slice(2);
const opt = (n: string) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : undefined; };
const values = new Set(["port", "get", "now"].flatMap((n) => { const v = opt(n); return v !== undefined ? [v] : []; }));
const dir = args.find((a) => !a.startsWith("--") && !values.has(a));
if (!dir || !existsSync(join(dir, "venture.json"))) { console.error("usage: node packages/naive/src/interfaces/cli/start-release.ts <venture dir> [--port n] | --get <path>"); process.exit(2); }
if (!readRelease(dir)) { console.error(`no release in ${dir}: run node packages/naive/src/router/orchestration/build-release.ts ${dir} first`); process.exit(1); }

const get = opt("get");
if (get !== undefined) {
  const a = answer(dir, "GET", get, { draw: svg });
  process.stdout.write(a.body);
  process.exit(a.status < 400 ? 0 : 1);
}

const port = opt("port") === undefined ? 4330 : Number(opt("port"));
if (!Number.isInteger(port) || port < 0 || port > 65535) { console.error(`--port ${opt("port")} is not a port`); process.exit(2); }
const server = createServer((req, res) => {
  const a = answer(dir, req.method ?? "", req.url ?? "/", { draw: svg });
  res.writeHead(a.status, { "content-type": a.type, "cache-control": "no-cache", ...(a.allow ? { allow: a.allow } : {}) });
  res.end(req.method === "HEAD" ? undefined : a.body);
});
server.listen(port, "127.0.0.1", () => {
  const m = readRelease(dir);
  console.log(`serving release ${m?.release} of ${m?.venture} read-only at http://127.0.0.1:${(server.address() as import("node:net").AddressInfo).port}/`);
});
for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => server.close(() => process.exit(0)));
