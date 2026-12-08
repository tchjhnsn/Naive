# Run

TLC reached more states than the chart budget of 500, so the chart draws only the bug paths: 3 states and 4 arrows.

## AgentStartsOnce breaks
The shortest path has 5 steps:
0. Not started
1. the program starts the run: Running steps
2. an agent writes a step's records: Running steps
3. the process crashes: Crashed, durable journal kept
4. the process resumes from the journal: Running steps
5. an agent writes a step's records: Running steps

## Rules not checked
FinishedMeansProven, OnlyAPersonLeavesWaiting, NoDeadlock, EndsStay
After the first break, each TLC run stops at 100,000 distinct states. A run reached that bound before it checked these rules in every state.
