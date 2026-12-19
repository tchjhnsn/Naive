# Claim model

A TLA+ model of the claims in D11 ([Claims: one agent per build](../../../D11-build-readiness/README.md)): two agents race for one build, a claim can expire while its holder keeps working, and the merge queue lands at most one agent's work. It was written before any claim code, and the code follows it.

- `TakeClaim` is the push of `refs/claims/<build>`. With `ATOMIC` it is git's create-only ref update; the claim command that does it is not built.
- `Merge` is the merge queue running the preflight. Today the preflight derives a build's readiness here, [`readiness` in packages/daedalus/scripts/preflight.ts](../../../../../packages/daedalus/scripts/preflight.ts#L254-L275), and the claim check (`GUARD`) is one more gate it will add; that gate is not built.
- `Expire` is the expiry job, which is not built.

## Files

| File | Holds |
|---|---|
| [`Claim.tla`](Claim.tla) | The model: who holds each build, what each agent last read, what it builds, its open pull requests, what merged, and whether a claim was ever taken from its holder |
| [`design.cfg`](design.cfg) | Atomic claim and the guard at merge: `NoOverlap` and `NeverStolen` hold, 108 states |
| [`noatomic.cfg`](noatomic.cfg) | Agents read the list and then write: `NeverStolen` breaks in 2 steps |
| [`noguard.cfg`](noguard.cfg) | No claim check at merge: `NoOverlap` breaks in 7 steps |

Run pstack's statechart command (its `pstack/scripts/statechart`, TLC) on `Claim.tla` once per config with `--config <file>`.
