# RunPlus

TLC reached more states than the chart budget of 500, so the chart draws only the bug paths: 4 states and 5 arrows.

## OneChildPerStep breaks
The shortest path has 7 steps:
0. First step running
1. step a is proven: Parallel group running
2. a group step settles: Parallel group running
3. a group step settles: Parallel group running
4. the join holds and the child run starts: Waiting on the child run
5. the process crashes: Crashed
6. the process resumes from the journal: Parallel group running
7. the join holds and the child run starts: Waiting on the child run

## Rules not checked
JoinHolds, NoOrphanChild, FinishedMeansChildFinished, RerunCarriesOnlyProven, NoDeadlock
After the first break, each TLC run stops at 100,000 distinct states. A run reached that bound before it checked these rules in every state.
