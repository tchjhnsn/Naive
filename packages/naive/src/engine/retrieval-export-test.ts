// node packages/naive/src/engine/retrieval-export-test.ts

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { freshness } from "./freshness.ts";
import type { RetrievalDocument } from "./retrieval-export.ts";

// Business time is pinned, so this process and every run it spawns read the same instant: the exported
// freshness is then the same bytes each run, and the example venture holds fresh, stale and expired
// records at once (platform/clock.ts).
process.env.NAIVE_NOW = "2027-06-01T00:00:00.000Z";
const STATES = new Set(["fresh", "stale", "expired"]);

const script = fileURLToPath(new URL("./retrieval-export.ts", import.meta.url));
const naive = fileURLToPath(new URL("../interfaces/cli/naive.ts", import.meta.url));
const repo = fileURLToPath(new URL("../../../..", import.meta.url));
const example = join(repo, "packages/naive/src/records/examples/coaching/ventures/steadfast");

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => {
  console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 600)}`}`);
  if (!ok) failed++;
};

const tmp = mkdtempSync(join(tmpdir(), "retrieval-export-"));
const dir = join(tmp, "steadfast");
const out = join(tmp, "out");

function hashTree(root: string): string {
  const files: string[] = [];
  const walk = (folder: string): void => {
    for (const name of readdirSync(folder)) {
      const path = join(folder, name);
      if (statSync(path).isDirectory()) walk(path);
      else files.push(path);
    }
  };
  walk(root);
  files.sort();
  const hash = createHash("sha256");
  for (const file of files) {
    hash.update(relative(root, file));
    hash.update("\0");
    hash.update(readFileSync(file));
    hash.update("\0");
  }
  return hash.digest("hex");
}

function snap(root: string): Map<string, string> {
  const files = new Map<string, string>();
  const walk = (folder: string): void => {
    for (const name of readdirSync(folder)) {
      const path = join(folder, name);
      if (statSync(path).isDirectory()) walk(path);
      else files.set(relative(root, path), readFileSync(path, "utf8"));
    }
  };
  if (existsSync(root)) walk(root);
  return files;
}

function sameSnap(left: Map<string, string>, right: Map<string, string>): boolean {
  if (left.size !== right.size) return false;
  for (const [path, text] of left) if (right.get(path) !== text) return false;
  return true;
}

function isDocument(value: unknown): value is RetrievalDocument {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const row = value as Record<string, unknown>;
  const citation = row.citation;
  if (!citation || typeof citation !== "object" || Array.isArray(citation)) return false;
  const cite = citation as Record<string, unknown>;
  return typeof row.route === "string"
    && typeof row.record_type === "string"
    && (row.function === null || typeof row.function === "string")
    && typeof row.freshness === "string" && STATES.has(row.freshness)
    && typeof row.text === "string"
    && typeof row.url === "string"
    && typeof cite.sha256 === "string"
    && typeof cite.at === "string";
}

function readDocuments(raw: string): RetrievalDocument[] {
  const docs: RetrievalDocument[] = [];
  for (const line of raw.split("\n")) {
    if (!line) continue;
    const parsed: unknown = JSON.parse(line);
    if (!isDocument(parsed)) throw new Error("a retrieval.jsonl line is not a document");
    docs.push(parsed);
  }
  return docs;
}

const run = (args: string[]) => spawnSync(process.execPath, [script, ...args], { encoding: "utf8" });

try {
  cpSync(example, dir, { recursive: true });
  writeFileSync(join(dir, "customers", "hidden.json"), `${JSON.stringify({ id: "hidden", name: "Hidden Person Unique", private: true }, null, 2)}\n`);
  writeFileSync(join(dir, "customers", "secret.json"), `${JSON.stringify({ id: "secret", name: "Secret Person Unique", sensitive: true }, null, 2)}\n`);
  writeFileSync(join(dir, ".env"), "SECRET_MARKER=should-not-export\n");
  const prov = (entity: string, sha256: string): string => `${JSON.stringify({ at: "2026-12-02T00:00:00.000Z", entity, activity: "create", sha256, prev: "genesis", hash: "11".repeat(32) })}\n`;
  const log = join(dir, "provenance.jsonl");
  const prior = readFileSync(log, "utf8");
  appendFileSync(log, `${prior.endsWith("\n") || prior.length === 0 ? "" : "\n"}${prov("customers/hidden.json", "aa".repeat(32))}${prov("customers/secret.json", "bb".repeat(32))}`);

  const before = hashTree(dir);
  mkdirSync(out);
  writeFileSync(join(out, "keep.txt"), "keep this\n");

  const first = run([dir, "--out", out, "--json"]);
  expect("the first run exits 0", first.status === 0, first.stderr || first.stdout);
  const after = hashTree(dir);
  expect("the venture is unchanged after the export", before === after);

  const raw = readFileSync(join(out, "retrieval.jsonl"), "utf8");
  expect("retrieval.jsonl ends with a newline", raw.endsWith("\n") && !raw.endsWith("\n\n"));
  const docs = readDocuments(raw);
  expect(`exported ${docs.length} documents`, docs.length > 0);
  const routes = docs.map((doc) => doc.route);
  const sorted = [...routes].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  expect("documents are in route order", routes.join("\n") === sorted.join("\n"));

  const report: unknown = first.status === 0 ? JSON.parse(first.stdout) : null;
  const reported = report && typeof report === "object" ? report as Record<string, unknown> : {};
  const reportedRoutes = Array.isArray(reported.routes) ? reported.routes.map((route) => String(route)).join("\n") : "";
  expect("json report names the count, the format and the routes", reported.ok === true && reported.format === "jsonl" && reported.documents === docs.length && typeof reported.omitted === "number" && reportedRoutes === routes.join("\n"), reported);
  console.log(`documents ${docs.length} omitted ${String(reported.omitted)}`);

  expect("the private record is absent and c-001 is present", !docs.some((doc) => doc.route === "customers/hidden") && !raw.includes("Hidden Person Unique") && docs.some((doc) => doc.route === "customers/c-001"));
  expect("the sensitive record is absent", !docs.some((doc) => doc.route === "customers/secret") && !raw.includes("Secret Person Unique"));
  expect("the env file is absent", !raw.includes("SECRET_MARKER"));

  const hashes = new Set<string>();
  for (const line of readFileSync(log, "utf8").split("\n")) {
    if (!line) continue;
    const row: unknown = JSON.parse(line);
    if (row && typeof row === "object" && typeof (row as { sha256?: unknown }).sha256 === "string") hashes.add((row as { sha256: string }).sha256);
  }
  expect("every citation sha256 is on a provenance line", docs.every((doc) => hashes.has(doc.citation.sha256)));

  const customer = docs.find((doc) => doc.route === "customers/c-001");
  expect("c-001 is a marketing customer at the steadfast url", customer?.record_type === "customer" && customer.function === "marketing-and-sales" && customer.url === "/ventures/steadfast/customers/c-001", customer);
  expect("c-001 text cites a real string field", !!customer && customer.text.includes("Priya S.") && customer.text.includes("Source: `customers/c-001`#name"));
  expect("c-001 text is not the raw JSON object", !!customer && !customer.text.includes("{\"id\""));
  const rawLine = raw.split("\n").find((line) => line.includes("\"route\":\"customers/c-001\""));
  expect("jsonl keys are citation, freshness, function, record_type, route, text, url", !!rawLine && rawLine.startsWith("{\"citation\":{\"at\":") && rawLine.indexOf("\"sha256\":") < rawLine.indexOf("\"freshness\":") && rawLine.indexOf("\"freshness\":") < rawLine.indexOf("\"function\":") && rawLine.indexOf("\"function\":") < rawLine.indexOf("\"record_type\":"));

  const fresh = await freshness(dir);
  const states = new Map(fresh.items.map((item) => [item.route, item.state]));
  expect("every document carries the freshness the venture itself reports", docs.every((doc) => STATES.has(doc.freshness) && states.get(doc.route) === doc.freshness), docs.filter((doc) => states.get(doc.route) !== doc.freshness).map((doc) => ({ route: doc.route, said: doc.freshness, reports: states.get(doc.route) })).slice(0, 3));
  const counted = { fresh: 0, stale: 0, expired: 0 };
  for (const doc of docs) counted[doc.freshness]++;
  expect("the export carries fresh, stale and expired records at once", counted.fresh > 0 && counted.stale > 0 && counted.expired > 0, counted);

  const marker = readFileSync(join(out, ".naive-retrieval"), "utf8");
  expect("the marker lists retrieval.jsonl and not keep.txt", marker.startsWith("# naive-retrieval\n") && marker.includes("retrieval.jsonl\n") && !marker.includes("keep.txt"));

  const firstSnap = snap(out);
  const second = run([dir, "--out", out, "--json"]);
  expect("the second run exits 0", second.status === 0, second.stderr || second.stdout);
  const secondSnap = snap(out);
  expect("two runs are byte-identical, including the marker", sameSnap(firstSnap, secondSnap));
  expect("keep.txt is still there after two runs", secondSnap.get("keep.txt") === "keep this\n");
  expect("the venture is unchanged after the second run", hashTree(dir) === before);

  const inside = join(dir, "retrieval-out");
  const refused = run([dir, "--out", inside]);
  expect("an output folder inside the venture exits 1", refused.status === 1, refused.stderr);
  expect("a refused run writes nothing inside the venture", !existsSync(inside) && !existsSync(join(dir, "retrieval.jsonl")) && !existsSync(join(dir, ".naive-retrieval")));
  expect("the venture is unchanged after the refusal", hashTree(dir) === before);

  const missing = run([dir]);
  expect("a missing --out exits 2", missing.status === 2, missing.stderr);

  const mdOut = join(tmp, "md");
  const md = run([dir, "--out", mdOut, "--format", "md"]);
  expect("markdown format exits 0", md.status === 0, md.stderr || md.stdout);
  const page = readFileSync(join(mdOut, "customers", "c-001.md"), "utf8");
  const c001 = docs.find((doc) => doc.route === "customers/c-001");
  expect("the markdown header names the route, the type, the function, the freshness and the citation", page.startsWith(`# customers/c-001\n\nRoute: customers/c-001\nRecord type: customer\nFunction: marketing-and-sales\nFreshness: ${c001?.freshness ?? "?"}\nCitation: `) && page.includes("URL: /ventures/steadfast/customers/c-001\n") && page.includes("Source: `customers/c-001`#name"));

  const viaOut = join(tmp, "via-cli");
  const via = spawnSync(process.execPath, [naive, "export", "retrieval", dir, "--out", viaOut, "--json"], { encoding: "utf8" });
  expect("naive export retrieval exits 0", via.status === 0, via.stderr || via.stdout);
  expect("the cli writes the same jsonl", existsSync(join(viaOut, "retrieval.jsonl")) && readFileSync(join(viaOut, "retrieval.jsonl"), "utf8") === raw);
  expect("the venture is unchanged after markdown and the cli", hashTree(dir) === before);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("all passed");
