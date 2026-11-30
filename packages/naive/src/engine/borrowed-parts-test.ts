#!/usr/bin/env node
// The pure half of borrowed parts (EE-268, packages/naive/src/engine/borrowed-parts.ts): which slots are empty, the
// short list read against the blocks the target adopted (requires, conflicts, and a requirement dropped in turn),
// the judge request, and the reading of its answers against the 0.7 and 0.3 lines. No I/O and no model.
//
//   node packages/naive/src/engine/borrowed-parts-test.ts

import { blocksOf, emptySlots, originalsOf, partIdFor, rankRequest, readRanking, shortlist, type Block } from "./borrowed-parts.ts";
import type { Part } from "./target-parts.ts";
import type { PatternCatalog } from "../records/types/records.d.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 600)}`}`); if (!ok) failed++; };

// A small catalog over two sub-matrices: model blocks with a requirement chain and a conflict, and a team block.
const block = (id: string, submatrix: string, requires: string[] = [], conflicts: string[] = []) =>
  ({ id, name: id, slot: { submatrix }, summary: `the ${id} block`, requires, conflicts, instances: [], pointer: { ref: "x" } });
const catalog = {
  id: "c", blocks: [
    block("subscription", "business-model", [], ["one-off"]),
    block("one-off", "business-model", [], ["subscription", "franchise-team"]),
    block("freemium", "business-model", ["subscription"]),
    block("upsell", "business-model", ["freemium"]),
    block("franchise-team", "team", [], ["one-off"]),
    block("crew", "team"),
  ],
} as unknown as Partial<PatternCatalog>;
const library: Block[] = blocksOf([catalog]);
const at = "2026-11-29T00:00:00Z";
const original = (id: string, anatomy: string, value: string): Part => ({ id, slot: { anatomy }, value, origin: { kind: "original" }, accepted_by: "Torian", accepted_at: at });
const adopted = (id: string, anatomy: string, b: string): Part => ({ id, slot: { anatomy }, origin: { kind: "adopted", block: `c/${b}` }, accepted_by: "Torian", accepted_at: at });
const keys = (bs: { key: string }[]) => bs.map((b) => b.key).join(",");

expect("blocksOf keys every block and its requires and conflicts by catalog", library[2].key === "c/freemium" && library[2].requires.join() === "c/subscription" && library[1].conflicts.join() === "c/subscription,c/franchise-team");

// Empty slots: only sub-matrices some block fills, and only accepted parts fill them.
const teams = original("teams", "customer", "Founding teams of one to five.");
expect("with no accepted part in them, both slots a block fills are empty, in the library's order", emptySlots([teams], library).join() === "business-model,team");
expect("an accepted part in the team sub-matrix fills it", emptySlots([teams, original("two-founders", "team", "Two founders.")], library).join() === "business-model");
expect("a part nobody accepted fills no slot", emptySlots([{ ...original("two-founders", "team", "Two founders."), accepted_by: undefined, accepted_at: undefined }], library).join() === "business-model,team");

// The short list with nothing adopted: every block of an empty slot whose requires are listed or adopted.
const open = shortlist([teams], library);
expect("with nothing adopted every block of each empty slot is listed, conflicting pairs included, in catalog order",
  keys(open[0].blocks) === "c/subscription,c/one-off,c/freemium,c/upsell" && keys(open[1].blocks) === "c/franchise-team,c/crew" && open[0].dropped.length === 0, open);

// Conflicts: an adopted team block drops the model block it conflicts with, from either side's list.
const withTeam = shortlist([teams, adopted("franchise", "team", "franchise-team")], library);
expect("an adopted block fills its slot, so only the business model is listed", withTeam.length === 1 && withTeam[0].slot === "business-model");
expect("a block that conflicts with an adopted block is dropped, saying which",
  keys(withTeam[0].blocks) === "c/subscription,c/freemium,c/upsell" && withTeam[0].dropped[0]?.block === "c/one-off" && /conflicts with c\/franchise-team/.test(withTeam[0].dropped[0].why), withTeam);
const oneSided = blocksOf([{ ...catalog, blocks: catalog.blocks?.map((b) => (b.id === "one-off" ? { ...b, conflicts: ["subscription"] } : b)) } as Partial<PatternCatalog>]);
expect("a conflict written only on the adopted block's side still drops the other", shortlist([adopted("franchise", "team", "franchise-team")], oneSided)[0].dropped.some((d) => d.block === "c/one-off"));

// Requires: a block whose required block is gone is dropped, and so is a block that required it, in turn.
const noSub = blocksOf([{ ...catalog, blocks: catalog.blocks?.map((b) => (b.id === "subscription" ? { ...b, slot: { submatrix: "team" } } : b)) } as Partial<PatternCatalog>]);
const chain = shortlist([adopted("crew-part", "team", "crew")], noSub);
expect("a block requiring one that is neither adopted nor listed is dropped, and the block requiring it after it",
  keys(chain[0].blocks) === "c/one-off" && chain[0].dropped.map((d) => d.block).join() === "c/freemium,c/upsell" && /requires c\/subscription/.test(chain[0].dropped[0].why), chain);
const viaAdopted = shortlist([adopted("crew-part", "team", "crew"), adopted("sub", "team", "subscription")], noSub);
expect("a required block the target already adopted keeps the block that requires it", keys(viaAdopted[0].blocks) === "c/freemium,c/upsell", viaAdopted);

// An empty slot with nothing left on it is still reported, with an empty list.
const allGone = shortlist([adopted("franchise", "team", "franchise-team")], blocksOf([{ id: "c", blocks: [block("one-off", "business-model", [], ["franchise-team"]), block("franchise-team", "team", [], ["one-off"])] } as unknown as Partial<PatternCatalog>]));
expect("an empty slot whose every block disagrees with the target is listed with no blocks", allGone.length === 1 && allGone[0].blocks.length === 0 && allGone[0].dropped.length === 1, allGone);

// The request: the original parts' values, redacted, and one Choice plus a Noul.
const secret = original("pricing", "business-model", "Charge 10 dollars, api_key=sk-abcdefghijklmnopqrstuvwxyz123456");
const originals = originalsOf([teams, secret, adopted("crew-part", "team", "crew"), { id: "goal", slot: { record: "foundation/goals/first" }, origin: { kind: "original" }, accepted_by: "Torian", accepted_at: at }]);
expect("originals are the accepted original parts with a value, adopted and linked parts left out", originals.map((o) => o.id).join() === "teams,pricing");
expect("an original part's value is redacted before it is sent", !originals[1].value.includes("sk-abcdefghijklmnopqrstuvwxyz123456"), originals[1]);
const req = rankRequest(open[0], originals);
const choice = req.questions.block as { type: string; criteria: Record<string, string> };
expect("the request asks one Choice over the short list and none, and the companion Noul, over the original parts",
  choice.type === "choice" && Object.keys(choice.criteria).join() === "c/subscription,c/one-off,c/freemium,c/upsell,none" && req.questions["block-none"].type === "noul"
  && JSON.stringify(req.state).includes("Founding teams") && /business-model/.test(JSON.stringify(req.questions)), req);

// Reading the answers at the lines.
const c = (choice: string, confidence: number, probabilities: Record<string, number> = {}) => ({ type: "choice" as const, choice, confidence, probabilities });
const n = (noul: number) => ({ type: "noul" as const, noul });
const ranked = readRanking({ block: c("c/subscription", 0.8, { "c/subscription": 0.8, "c/freemium": 0.4, "c/upsell": 0.35, "c/one-off": 0.31, none: 0.02 }), "block-none": n(0.1) });
expect("a sure pick leads, with at most two more at or above the no line, best first",
  ranked.kind === "ranked" && ranked.picks.map((p) => p.block).join() === "c/subscription,c/freemium,c/upsell", ranked);
expect("a pick below the yes line ranks nothing", readRanking({ block: c("c/subscription", 0.6), "block-none": n(0.1) }).kind === "unsure");
expect("a companion Noul above the no line ranks nothing", readRanking({ block: c("c/subscription", 0.9), "block-none": n(0.4) }).kind === "unsure");
expect("none as the pick ranks nothing", readRanking({ block: c("none", 0.9), "block-none": n(0.1) }).kind === "unsure");
expect("a missing answer ranks nothing", readRanking({}).kind === "unsure");
expect("a part takes the block's id unless the target already has a part by it", partIdFor("c/crew", new Set()) === "crew" && partIdFor("c/crew", new Set(["crew"])) === "adopted-crew");

if (failed) { console.error(`\n${failed} failing`); process.exit(1); }
console.log("\nall passing");
