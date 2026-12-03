// Checks a venture's target architecture (EE-266, docs/design/MAKERS_TARGET_BASELINE_GAP_2026-11-29.md):
// foundation/target/business.json and every foundation/target/products/<product>.json.
//
//   node packages/naive/src/checks/check-target.ts <venture dir> [--json]
//
// The router refuses an agent's write that sets or changes a part's acceptance (packages/naive/src/engine/kinds/target-part.ts, admitted in packages/naive/src/platform/graph/admit.ts).
// This is the check at rest, which also catches a hand edit. It fails when:
//   - a target does not match target-architecture.schema.json, its level is not its file's, or a product target names
//     another product than its file name;
//   - a product target has no product card (products/<product>.json) or no business target to nest under;
//   - a part's slot does not exist: a Venture Anatomy sub-matrix on the business target, a Product Anatomy column on a
//     product target, or a linked telos, goal, requirement or bet the venture does not hold;
//   - a linked part carries a value, or a part of a sub-matrix or a column says nothing and adopts no block;
//   - an adopted block is not in the pattern library (packages/naive/library/patterns/), or fills another sub-matrix
//     than the part's slot;
//   - the concept of operations does not link the telos, or a part id is used twice;
//   - a part is accepted by someone who is not a person of the venture (a role, or a name outside people/people.json and
//     the delegation's founders when the venture names people).
// The rules are packages/naive/src/engine/target.ts, which naive target propose and accept apply before they write.
// The gap is read on each call by packages/naive/src/engine/gap.ts and stored nowhere, so nothing here checks it;
// the phase change refusing on a gated gap is lifecycle.ts, and the recommendations for an empty slot are borrowed-parts.ts.
// Findings exit 1; a venture whose files cannot be read exits 2. --json prints { ok, errors, checked }.

import { Effect } from "effect";
import { runMain } from "../core/effect/run.ts";
import { targetErrors } from "../engine/target.ts";

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const json = args.includes("--json");
  const [dir] = args.filter((a) => !a.startsWith("--"));
  if (!dir) { console.error("usage: node packages/naive/src/checks/check-target.ts <venture dir> [--json]"); process.exit(2); }
  await runMain(Effect.map(targetErrors(dir), ({ errors, checked }) => {
    if (json) console.log(JSON.stringify({ ok: !errors.length, errors, checked }, null, 2));
    else for (const e of errors) console.error(`FAIL  ${e}`);
    if (errors.length) { process.exitCode = 1; return; }
    if (!json) console.log(`ok  ${checked} target(s): slots, links, adopted blocks, nesting and acceptance hold. The gap is naive target gap.`);
  }));
}
