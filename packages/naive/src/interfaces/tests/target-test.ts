#!/usr/bin/env node
// The target architecture end to end (EE-266, docs/design/MAKERS_TARGET_BASELINE_GAP_2026-11-29.md) on a venture made
// with init-venture: an agent proposes parts of the business target and cannot accept one, through naive target
// accept or by writing accepted_by through the router; a person decides and the part lands accepted in their name,
// through naive target accept and through mentura's decide and merge doors; a St. Gallen block is adopted into the
// business model sub-matrix and a wrong-slot adoption is refused; a product target nests under the business target;
// naive target show prints it; and check-target passes on what the doors wrote.
//
//   node packages/naive/src/interfaces/tests/target-test.ts

import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { approve, merge } from "../../engine/decisions.ts";
import { applyTargetPatch } from "../../engine/target-parts.ts";
import { actorOf } from "../../platform/graph/admit.ts";
import { targetAdmission } from "../../engine/kinds/target-part.ts";
import { call } from "../../router/router.ts";
import type { TargetArchitecture } from "../../records/types/records.d.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 600)}`}`); if (!ok) failed++; };
const src = new URL("../../", import.meta.url).pathname;
const NAIVE = join(src, "interfaces/cli/naive.ts");
const CHECK = join(src, "checks/check-target.ts");
const ws = mkdtempSync(join(tmpdir(), "target-"));
const dir = join(ws, "v");

/** The environment of a child: no agent acting unless the case says one is. */
const env = (agent?: string): NodeJS.ProcessEnv => {
  const e: NodeJS.ProcessEnv = { ...process.env };
  for (const k of ["MENTURA_ACTOR", "MENTURA_ACTOR_ID", "MENTURA_MODEL", "MENTURA_PERSON"]) Reflect.deleteProperty(e, k);
  return agent ? { ...e, MENTURA_ACTOR_ID: agent } : e;
};
const naive = (args: string[], agent?: string) => { const r = spawnSync(process.execPath, [NAIVE, ...args], { cwd: dir, encoding: "utf8", env: env(agent) }); return { status: r.status, out: r.stdout + r.stderr }; };
const partFile = (name: string, part: unknown): string => { const f = join(ws, `${name}.json`); writeFileSync(f, JSON.stringify(part)); return f; };
const target = (rel = "foundation/target/business.json"): TargetArchitecture => JSON.parse(readFileSync(join(dir, rel), "utf8"));
const write = (input: unknown, agent?: string) => call({ venture: "v", workspace: ws, route: "foundation/target", action: "write", ...(agent ? { actor_id: agent } : { actor: "person" as const }), input });

const addOn = { id: "add-on-revenue", slot: { anatomy: "business-model" }, value: "A cheap base with paid extras.", origin: { kind: "adopted", block: "st-gallen-business-models/add-on" }, why: "Most of the margin comes from the options." };
const teams = { id: "small-teams", slot: { anatomy: "customer", cell: "segment" }, value: "Founding teams of one to five people.", origin: { kind: "original" } };

try {
  const init = spawnSync(process.execPath, [join(src, "engine/init-venture.ts"), dir, "v"], { encoding: "utf8", env: env() });
  expect("init-venture makes the venture", init.status === 0, init.stderr);
  mkdirSync(join(dir, "people"), { recursive: true });
  writeFileSync(join(dir, "people/people.json"), JSON.stringify({ venture: "v", mode: "solo", people: [{ id: "founder", name: "Torian", role: "founder" }] }, null, 2));

  // The agent proposes a St. Gallen block for the business model sub-matrix. It lands as a candidate, not a part.
  const proposed = naive(["target", "propose", "--part", partFile("add-on", addOn), "--json"], "strategy-agent");
  const p1 = JSON.parse(proposed.out || "{}") as { decision?: string; added?: boolean };
  expect("an agent's proposal files the part as a candidate on target-business", proposed.status === 0 && p1.decision === "target-business" && p1.added === true, proposed);
  const decision = JSON.parse(readFileSync(join(dir, "foundation/target/decisions/business.decision.json"), "utf8"));
  expect("the candidate's patch adds the part and the target's level, and names the agent who proposed it",
    decision.status === "open" && decision.candidates?.[0]?.id === "add-on-revenue" && decision.candidates[0].proposed_by?.id === "strategy-agent"
    && decision.candidates[0].patch.some((x: { field: string }) => x.field === "parts") && decision.candidates[0].patch.some((x: { field: string; value: unknown }) => x.field === "level" && x.value === "business"), decision);
  const again = naive(["target", "propose", "--part", partFile("add-on", addOn), "--json"], "strategy-agent");
  expect("a rerun of the same part adds nothing", again.status === 0 && (JSON.parse(again.out) as { added: boolean }).added === false
    && JSON.parse(readFileSync(join(dir, "foundation/target/decisions/business.decision.json"), "utf8")).candidates.length === 1, again);
  const carries = naive(["target", "propose", "--part", partFile("accepted", { ...teams, accepted_by: "strategy-agent", accepted_at: "2026-11-29T00:00:00Z" })], "strategy-agent");
  expect("a proposal that carries its own acceptance is refused, naming naive target accept", carries.status === 1 && /naive target accept small-teams --by <person>/.test(carries.out), carries);

  // Adoption is held to the block's slot and to the library.
  const wrongSlot = naive(["target", "propose", "--part", partFile("wrong-slot", { ...addOn, id: "add-on-customers", slot: { anatomy: "customer" } })], "strategy-agent");
  expect("adopting a block into another sub-matrix than the one it fills is refused, naming the right slot", wrongSlot.status === 1 && /fills the business-model sub-matrix/.test(wrongSlot.out) && /"anatomy": "business-model"/.test(wrongSlot.out), wrongSlot);
  const noBlock = naive(["target", "propose", "--part", partFile("no-block", { ...addOn, id: "teleport", origin: { kind: "adopted", block: "st-gallen-business-models/teleport" } })], "strategy-agent");
  expect("adopting a block the pattern library lacks is refused", noBlock.status === 1 && /not a block of the pattern library/.test(noBlock.out), noBlock);
  const noSub = naive(["target", "propose", "--part", partFile("no-sub", { ...teams, id: "weather", slot: { anatomy: "weather" } })], "strategy-agent");
  expect("a slot the Venture Anatomy Matrix lacks is refused", noSub.status === 1 && /weather is not a sub-matrix/.test(noSub.out), noSub);
  const noLink = naive(["target", "propose", "--part", partFile("no-link", { id: "first-goal", slot: { record: "foundation/goals/first-ten" }, origin: { kind: "original" } })], "strategy-agent");
  expect("a linked goal the venture does not hold is refused, since a target links a record and never copies it", noLink.status === 1 && /does not hold/.test(noLink.out), noLink);

  // The agent cannot accept, by the command or by writing the field through the router.
  const agentAccepts = naive(["target", "accept", "add-on-revenue", "--by", "Torian"], "strategy-agent");
  expect("an agent running naive target accept is refused: only a person accepts a part", agentAccepts.status === 1 && /only a person accepts a part/.test(agentAccepts.out), agentAccepts);
  const stamped = await write({ level: "business", parts: [{ ...addOn, accepted_by: "Torian", accepted_at: "2026-11-29T00:00:00Z" }] }, "strategy-agent");
  expect("an agent writing accepted_by through the router is refused before the gate, naming the commands to run",
    !stamped.ok && (stamped as { gate_rule?: string }).gate_rule === "target-acceptance" && /naive target propose --part/.test(stamped.error ?? "") && /naive target accept add-on-revenue --by <person>/.test(stamped.error ?? ""), stamped);

  // The person decides, and the part lands accepted in their name.
  const accepted = naive(["target", "accept", "add-on-revenue", "--by", "Torian", "--json"]);
  const a1 = JSON.parse(accepted.out || "{}") as { decision?: string; accepted_by?: string };
  const b1 = target();
  expect("a person's accept decides and merges target-business, and the part lands accepted by them",
    accepted.status === 0 && a1.decision === "target-business" && b1.level === "business" && b1.parts[0]?.id === "add-on-revenue" && b1.parts[0].accepted_by === "Torian" && typeof b1.parts[0].accepted_at === "string"
    && b1.parts[0].origin.kind === "adopted", { accepted, b1 });
  const changed = await write({ ...b1, parts: [{ ...b1.parts[0], value: "Paid extras only." }] }, "strategy-agent");
  expect("an agent changing a part a person accepted is refused", !changed.ok && /accepted by Torian, so an agent may not change it/.test(changed.error ?? ""), changed);
  const removed = await write({ ...b1, parts: [] }, "strategy-agent");
  expect("an agent removing a part a person accepted is refused", !removed.ok && /may not remove it/.test(removed.error ?? ""), removed);

  // A second proposal goes on the next decision, since the first is decided. A person decides it with mentura's doors.
  const second = naive(["target", "propose", "--part", partFile("teams", teams), "--json"], "strategy-agent");
  expect("a proposal after the first decision is decided goes on target-business-2", second.status === 0 && (JSON.parse(second.out) as { decision: string }).decision === "target-business-2", second);
  const decided = approve(dir, "target-business-2", { by: "Torian", answer: "small-teams" });
  const merged = merge(dir, "target-business-2", { by: "Torian" });
  const b2 = target();
  expect("mentura decide and merge of the candidate count as the person's acceptance, and keep the part accepted before",
    decided.ok && merged.ok && b2.parts.length === 2 && b2.parts.find((p) => p.id === "small-teams")?.accepted_by === "Torian" && b2.parts.find((p) => p.id === "add-on-revenue")?.accepted_by === "Torian", { decided, merged, b2 });

  // An agent may still add a part nobody accepted through the router, and a person accepts it in place.
  const loose = await write({ ...b2, parts: [...b2.parts, { id: "cheap-base", slot: { anatomy: "business-model", cell: "pricing" }, value: "A base price under ten dollars.", origin: { kind: "original" } }] }, "strategy-agent");
  expect("an agent's write that adds an unaccepted part passes the acceptance rule", loose.ok, loose);
  const person = await write({ ...b2, parts: [...b2.parts, { id: "cheap-base", slot: { anatomy: "business-model", cell: "pricing" }, value: "A base price under ten dollars.", origin: { kind: "original" } }] });
  expect("a person writes the same part live", person.ok, person);
  const inPlace = naive(["target", "accept", "cheap-base", "--by", "Torian", "--json"]);
  expect("a person accepts a part already in the target, without a decision", inPlace.status === 0 && target().parts.find((p) => p.id === "cheap-base")?.accepted_by === "Torian" && !(JSON.parse(inPlace.out) as { decision?: string }).decision, inPlace);
  const twice = naive(["target", "accept", "cheap-base", "--by", "Torian"]);
  expect("accepting a part already accepted is refused and says by whom", twice.status === 1 && /already accepted by Torian/.test(twice.out), twice);

  // A product target nests under the business target and fills Product Anatomy columns.
  const promise = { id: "next-day", slot: { product_anatomy: "promise_delivery" }, value: "Orders arrive the next day.", origin: { kind: "original" } };
  const noCard = naive(["target", "propose", "--product", "shop", "--part", partFile("promise", promise)], "strategy-agent");
  expect("a product target for a product the venture lacks is refused", noCard.status === 1 && /has no product shop/.test(noCard.out), noCard);
  writeFileSync(join(dir, "products/shop.json"), JSON.stringify({ id: "shop", name: "Shop" }, null, 2));
  const anatomyOnProduct = naive(["target", "propose", "--product", "shop", "--part", partFile("anatomy-on-product", teams)], "strategy-agent");
  expect("a Venture Anatomy slot on a product target is refused", anatomyOnProduct.status === 1 && /only the business target has/.test(anatomyOnProduct.out), anatomyOnProduct);
  const onProduct = naive(["target", "propose", "--product", "shop", "--part", partFile("promise", promise), "--json"], "strategy-agent");
  expect("a product part is proposed on target-product-shop", onProduct.status === 0 && (JSON.parse(onProduct.out) as { decision: string }).decision === "target-product-shop", onProduct);
  const productAccepted = naive(["target", "accept", "next-day", "--product", "shop", "--by", "Torian"]);
  const shop = target("foundation/target/products/shop.json");
  expect("a person's accept writes the product target with its product and its parent", productAccepted.status === 0 && shop.level === "product" && shop.product === "shop" && shop.parent === "foundation/target" && shop.parts[0]?.accepted_by === "Torian", { productAccepted, shop });

  // show prints it, in words and as JSON.
  const shown = naive(["target"]);
  expect("naive target show prints each part with its slot, its origin and who accepted it, the product targets, and where borrowed parts are recommended",
    shown.status === 0 && /add-on-revenue {2}anatomy business-model {2}adopted st-gallen-business-models\/add-on {2}accepted by Torian/.test(shown.out) && /product targets: shop/.test(shown.out) && /naive target recommend/.test(shown.out), shown);
  const shownJson = naive(["target", "show", "--product", "shop", "--json"]);
  const sj = JSON.parse(shownJson.out || "{}") as { level?: string; parts?: { id: string; accepted: boolean }[] };
  expect("naive target show --product --json gives the product target", shownJson.status === 0 && sj.level === "product" && sj.parts?.[0]?.id === "next-day" && sj.parts[0].accepted === true, shownJson);

  // The check passes on everything the doors wrote, and catches a hand edit that hands acceptance to a role.
  const ok = spawnSync(process.execPath, [CHECK, dir], { encoding: "utf8" });
  expect("check-target passes on the targets the doors wrote", ok.status === 0, ok.stdout + ok.stderr);
  const edited = target();
  edited.parts[0] = { ...edited.parts[0], accepted_by: "strategy-agent" };
  writeFileSync(join(dir, "foundation/target/business.json"), JSON.stringify(edited, null, 2));
  const bad = spawnSync(process.execPath, [CHECK, dir], { encoding: "utf8" });
  expect("check-target catches a hand edit that names a role as the one who accepted", bad.status === 1 && /strategy-agent is a role/.test(bad.stdout + bad.stderr), bad.stdout + bad.stderr);

  // The pure rules on their own: a person may write anything, and a merge by a role stamps nothing.
  expect("targetWriteRefusal lets a person write acceptance", targetAdmission(null, { level: "business", parts: [{ ...teams, accepted_by: "Torian", accepted_at: "2026-11-29T00:00:00Z" }] }, actorOf("person", "Torian")).then === "pass");
  const byRole = applyTargetPatch("target-architecture", { level: "business", parts: [] }, "parts", [{ ...teams, accepted_by: "x", accepted_at: "2026-11-29T00:00:00Z" }], { person: null, at: "2026-11-29T00:00:00Z" });
  expect("applyTargetPatch by a role stamps nothing and drops the acceptance the patch carried", (byRole?.parts as { accepted_by?: string }[])?.[0]?.accepted_by === undefined, byRole);
  expect("applyTargetPatch leaves every other record type to merge's own rule", applyTargetPatch("goal", {}, "parts", [], { person: "Torian", at: "x" }) === null);
} finally {
  rmSync(ws, { recursive: true, force: true });
}
if (failed) { console.error(`\n${failed} failing`); process.exit(1); }
console.log("\nall passing");
