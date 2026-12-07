// Tests for naive publish build (the publishing gate, item 2): a canary in every internal field of a fixture
// venture never reaches any channel's output; an approved public variant does; an unapproved draft does not
// and is listed as pending; a variant that copies its source is refused at the gate; and a builder that
// reads a record directly is refused at the verify stage. Naive ships no channel: the fixture venture names
// its channels in naive.config.json, with Naive-owned stand-in builders (packages/naive/src/functions/marketing-and-sales/marketing/fixtures/).

import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { build as buildEffect, channelsFor } from "./publish-build.ts";
import { runSync } from "../../../core/effect/run.ts";
const build = (...a: Parameters<typeof buildEffect>) => runSync(buildEffect(...a));
import type { BuildRecord } from "./publish-build.ts";

const repo = new URL("../../../../../../", import.meta.url).pathname;
let failed = 0;
const expect = (name: string, ok: unknown, detail?: unknown) => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail)}`}`); if (!ok) failed++; };

const tmp = mkdtempSync(join(tmpdir(), "publish-build-"));
const v = join(tmp, "canary"), out = join(tmp, "out");
const w = (rel: string, x: unknown) => { mkdirSync(join(v, rel, ".."), { recursive: true }); writeFileSync(join(v, rel), typeof x === "string" ? x : JSON.stringify(x, null, 2)); };
const CANARY = "CANARY-9b1e";
w("venture.json", { id: "canary", name: "Canary", type: "software-startup", parent: null, owner: "self", status: "active", layers: {}, phase: "discovery", core: { promise: `${CANARY} promise: we help founders know the next decision to make.` } });
w("people/people.json", { venture: "canary", mode: "solo", people: [{ id: "founder", name: "Founder", role: "founder" }] });
w("foundation/problem.json", { venture: "canary", statement: `${CANARY} problem: founders cannot tell which decision matters most this week.`, segment: `${CANARY} segment: solo founders building with agents`, forms: [{ id: "f", statement: `${CANARY} form: nobody uses what they built` }], evidence: [] });
w("foundation/alignment.json", { venture: "canary", principles: [{ id: "p", statement: `${CANARY} principle: people decide by default, always` }] });
// The channels, named the way an app names them: builders relative to the venture folder.
const fx = (f: string) => relative(v, join(repo, "packages/naive/src/functions/marketing-and-sales/marketing/fixtures", f));
const channels = {
  site: { outputs: ["generated/venture-facts.json"], builders: [fx("facts.ts")] },
  artifact: { outputs: ["generated/venture-facts.json", "artifact/index.html"], builders: [fx("facts.ts"), fx("page.ts")] },
  foundation: { outputs: ["artifact/foundation.html"], builders: [fx("foundation.ts")] },
};
w("naive.config.json", { publish_build: { channels } });
const CHANNELS = channelsFor(v).channels;
const all = () => Object.keys(CHANNELS).flatMap((c) => CHANNELS[c].outputs.map((p) => { try { return readFileSync(join(out, p), "utf8"); } catch { return ""; } })).join("\n");

try {
  expect("the venture's naive.config.json names its channels, builders resolved against the venture folder", Object.keys(CHANNELS).join() === "site,artifact,foundation" && CHANNELS.site.builders[0] === join(repo, "packages/naive/src/functions/marketing-and-sales/marketing/fixtures/facts.ts"), CHANNELS);
  const none = build("site", join(repo, "packages/naive/src/records/examples/workspace/ventures/acme-labs"), { out });
  expect("a venture that names no channel has none: Naive ships no builder", !none.ok && /names no channel/.test(none.errors.join(" ")), none);
  for (const c of Object.keys(CHANNELS)) {
    const r = build(c, v, { out });
    expect(`${c}: builds with no public variant`, r.ok, r);
  }
  expect("a canary in an internal field reaches no channel's output", !all().includes(CANARY), all().match(new RegExp(`${CANARY}[^"<]*`))?.[0]);

  w("operations/marketing/content/problem.mdx", "---\nvariant_of: foundation/problem.json#statement\naudience: founder\npublish: false\n---\nPicking the decision that matters is the hard part now.\n");
  let r = build("artifact", v, { out });
  expect("an unapproved draft is listed as pending and not published", r.ok && r.pending.length === 1 && r.sources.length === 0 && !all().includes("Picking the decision"), r);

  w("foundation/problem.visibility.json", { fields: { statement: { visibility: "variant" } } });
  w("operations/marketing/content/problem.mdx", "---\nvariant_of: foundation/problem.json#statement\naudience: founder\npublish: true\napproved_by: Founder\n---\nPicking the decision that matters is the hard part now.\n");
  r = build("artifact", v, { out });
  const page = readFileSync(join(out, "artifact/index.html"), "utf8");
  expect("an approved variant (variant_of record#field) passes the gate and reaches the artifact", r.ok && page.includes("Picking the decision that matters") && r.sources[0]?.approved_by === "Founder", r);
  r = build("foundation", v, { out });
  expect("the foundation one-pager shows the approved variant, and no internal wording", r.ok && readFileSync(join(out, "artifact/foundation.html"), "utf8").includes("Picking the decision that matters") && !all().includes(CANARY), r);
  const rec = JSON.parse(readFileSync(join(out, "generated/publish-build.artifact.json"), "utf8")) as BuildRecord;
  expect("the build record names each output's sha256 and the variants it drew on", rec.outputs.every((o) => /^[0-9a-f]{64}$/.test(o.sha256)) && rec.sources.length === 1, rec);

  w("operations/marketing/content/problem.mdx", "---\nvariant_of: foundation/problem.json#statement\naudience: founder\npublish: true\napproved_by: Founder\n---\nproblem: founders cannot tell which decision matters most this week.\n");
  r = build("site", v, { out });
  expect("a variant that copies ten words of its source field is refused at the gate", !r.ok && r.stage === "gate", r);
  w("operations/marketing/content/problem.mdx", "---\nvariant_of: foundation/problem.json#statement\naudience: founder\npublish: true\n---\nPicking the decision that matters is the hard part now.\n");
  r = build("site", v, { out });
  expect("a published variant with no approver is refused at the gate", !r.ok && r.stage === "gate", r);
  w("operations/marketing/content/problem.mdx", "---\nvariant_of: foundation/problem.json#statement\naudience: founder\npublish: true\napproved_by: Founder\n---\nPicking the decision that matters is the hard part now.\n");

  // A builder that reads a record directly, as a marketing site's one-pager once did before this gate.
  const bad = join(tmp, "bad-builder.mjs");
  writeFileSync(bad, `import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
const p = JSON.parse(readFileSync(process.env.NAIVE_VENTURE + "/foundation/problem.json", "utf8"));
mkdirSync(process.env.NAIVE_PUBLISH_OUT + "/artifact", { recursive: true });
writeFileSync(process.env.NAIVE_PUBLISH_OUT + "/artifact/bad.html", "<p>" + p.segment + "</p>");\n`);
  r = build("bad", v, { out, channels: { bad: { outputs: ["artifact/bad.html"], builders: [bad] } } });
  expect("a builder that renders a record's own wording is refused at the verify stage", !r.ok && r.stage === "verify" && /foundation\/problem\.json#segment/.test(r.errors.join(" ")), r);

  expect("an unknown channel is refused", !build("nope", v, { out }).ok);
  const cli = spawnSync("node", [join(repo, "packages/naive/src/functions/marketing-and-sales/marketing/publish-build.ts"), "site", v, "--out", out], { encoding: "utf8" });
  expect("the command line runs the build", cli.status === 0 && /built site for canary/.test(cli.stdout), cli.stdout + cli.stderr);
  expect("every published fact is confirmed by construction, so no fact carries a status", !Object.values(JSON.parse(readFileSync(join(out, "generated/venture-facts.json"), "utf8"))).some((f) => f && typeof f === "object" && "status" in f));
  r = build("missing", v, { out, channels: { missing: { outputs: ["artifact/never.html"], builders: [fx("facts.ts")] } } });
  expect("an output the builders did not write is refused at the build stage", !r.ok && r.stage === "build", r);
  // An app registers its channels in code; an example venture builds its foundation one-pager through the gate.
  const example = build("foundation", join(repo, "packages/naive/src/records/examples/workspace/ventures/acme-labs"), { out, channels: { foundation: { outputs: ["artifact/foundation.html"], builders: [join(repo, "packages/naive/src/functions/marketing-and-sales/marketing/fixtures/foundation.ts")] } } });
  expect("channels registered in code build an example venture's foundation one-pager through the gate", example.ok, example);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
console.log(failed ? `${failed} failing` : "all passing");
process.exit(failed ? 1 : 0);
