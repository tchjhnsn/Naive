# Validation kit

In the box this kit is a reading of evidence nodes: one record per sub-score, graded from the evidence each one cites.

Purpose layer, second kit (EE-026). How probable it is that a venture is validated, from cited evidence rather than a declared phase.

| Part | Where |
| --- | --- |
| Record types | One per sub-score: `packages/naive/src/records/validation-<sub-score>.schema.json` at `<venture>/purpose/validation/<sub-score>.json`; all share `packages/naive/src/records/validation-evidence.schema.json` |
| Weights | `weights.json`: weights and floors by go-to-market path and venture kind (version 0.x, unevaluated) |
| Grading and score | `node packages/naive/src/checks/check-validation.ts <dir> [--json] [--score]`: GRADE levels per evidence item and record, data facts (Ellis share, retention levelling off, team gaps), and the validation score |
| Skills | `skills/problem-validation/`, `skills/validation-score/` |
| Templates | `templates/<sub-score>.md` for each record, plus `templates/problem-interview.md` |
| References | `references/references.json`, each naming the research method that found it (EE-233) |
| Behaviors | `features/problem-assessment.feature` with its step definitions beside it, run as a test by `node packages/naive/src/engine/bdd.ts packages/naive/src/functions/strategy/kits/validation/features/problem-assessment.feature` (EE-050) |

Sub-scores: problem, solution, product-market fit, pricing, go-to-market, team, operations readiness per MAD tier.

## Time

Code here reads business time from the one clock, `packages/naive/src/platform/clock.ts` (`now`, `nowMs`, `nowIso`), so `NAIVE_NOW` pins it for a simulation or a test, and reads `wallClock()` only for elapsed time, timeouts, lock staleness and unique names (EE-281). `node packages/naive/src/checks/check-clock.ts` fails on a direct read of the system clock.
