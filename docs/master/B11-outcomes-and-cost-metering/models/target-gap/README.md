# Target and gap model

A TLA+ model of one part of a target architecture and the gap between that part and its baseline, as [B11](../../README.md#8-the-target-and-its-gaps) states them (EE-266, EE-269). Two node kinds run the lifecycle on the one machine (EE-300): `target-part` and `gap`.

- `Add`, `Accept`, `Amend` and `Remove` are the target-part kind's four events. Add is open to anyone. Accept, amend and remove are a person's, and the door refuses an agent's on the rule `door-elsewhere`: [the kind's events in target-part.ts](../../../../../packages/naive/src/engine/kinds/target-part.ts#L55-L60).
- `Read` is the evidence reader's reading of the baseline, a reaction nobody refuses. `ChangeThing` and `ChangeTarget` are a person's choices on the gap's decision, and change-the-target needs a reason: [the gap kind's events, moves and guard in gap.ts](../../../../../packages/naive/src/engine/kinds/gap.ts#L68-L85).
- `Supersede` is the merge of a decided change-the-target. It writes the new part, stamped accepted by the person who decided, and a fresh gap starts on it. The old gap node stays in `target_changed`, which is absorbing. A fresh gap decision for the new part is not built.
- A reading that is unknown is modelled as `differs`, because nothing evidenced equals the target.

## Files

| File | Holds |
|---|---|
| [`TargetGap.tla`](TargetGap.tla) | The model: the part's state and who accepted it, the gap's state, who decided it and whether a reason was given |
| [`tg-design.cfg`](tg-design.cfg) | Every guard on: `AcceptedByPerson`, `GapOnAcceptedPart`, `DecidedByPerson` and `TargetChangedHasReason` hold, 9 distinct states |
| [`tg-agentaccepts.cfg`](tg-agentaccepts.cfg) | The door lets an agent accept a part: `AcceptedByPerson` breaks in 2 steps |
| [`tg-agentdecides.cfg`](tg-agentdecides.cfg) | The door lets an agent choose on a gap: `DecidedByPerson` breaks in 4 steps |
| [`tg-noreason.cfg`](tg-noreason.cfg) | No has-reason guard: `TargetChangedHasReason` breaks in 4 steps |
| [`view.mjs`](view.mjs) | Plain-English labels for the chart |

Run pstack's statechart command (its `pstack/scripts/statechart`, TLC) on `TargetGap.tla` once per config with `--config <file>` and `--view view.mjs`.
