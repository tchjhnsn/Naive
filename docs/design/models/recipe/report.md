# Recipe: TLC reports

Written by pstack's statechart command (TLC 1.7.4) from `Recipe.tla` with `view.ts`, one run per config. Each section below is that run's `report.md`, with its heading lowered one level.

## Recipe.cfg

TLC reached 251,425 states, more than the chart budget of 500, so the command wrote no chart.mmd.

### Rules that hold
TypeOK, OnlyAPersonMakesLive, HeldTipNeverRenders, FailedHoldoutNeedsOverride, OneOpenRollbackPerLive, BudgetsHold, HeldIsNotLive, MonitorNeverChangesLive

## Chart.cfg

TLC reached 230 states and 434 steps. The chart draws 4 states and 7 arrows.
The chart does not draw 186 steps that stay in one chart state.

### Rules that hold
TypeOK, OnlyAPersonMakesLive, HeldTipNeverRenders, FailedHoldoutNeedsOverride, OneOpenRollbackPerLive, BudgetsHold, HeldIsNotLive, MonitorNeverChangesLive

## ShippedGate.cfg

TLC reached more states than the chart budget of 500, so the chart draws only the bug paths: 2 states and 2 arrows.

### OnlyAPersonMakesLive breaks
The shortest path has 1 step:
0. None
1. an agent's keep lands live [the gate passes it]: Live

### HeldTipNeverRenders breaks
The shortest path has 2 steps:
0. None
1. an agent's keep lands live [the gate passes it]: Live
2. the signal pull renders the live recipe: Live

### Rules not checked
TypeOK, FailedHoldoutNeedsOverride, OneOpenRollbackPerLive, BudgetsHold, HeldIsNotLive, MonitorNeverChangesLive
After the first break, each TLC run stops at 100,000 distinct states. A run reached that bound before it checked these rules in every state.

## ShippedMask.cfg

TLC reached more states than the chart budget of 500, so the chart draws only the bug paths: 2 states and 2 arrows.

### OnlyAPersonMakesLive breaks
The shortest path has 1 step:
0. None
1. a call that says person while an agent acts writes it live: Live

### HeldTipNeverRenders breaks
The shortest path has 2 steps:
0. None
1. a call that says person while an agent acts writes it live: Live
2. the signal pull renders the live recipe: Live

### Rules not checked
TypeOK, FailedHoldoutNeedsOverride, OneOpenRollbackPerLive, BudgetsHold, HeldIsNotLive, MonitorNeverChangesLive
After the first break, each TLC run stops at 100,000 distinct states. A run reached that bound before it checked these rules in every state.

## ShippedRollback.cfg

TLC reached more states than the chart budget of 500, so the chart draws only the bug paths: 3 states and 4 arrows.

### OneOpenRollbackPerLive breaks
The shortest path has 5 steps:
0. None
1. a person writes it live: Live
2. the monitor files a rollback question: Rollback proposed
3. a person writes it live: Live
4. a person writes it live: Rollback proposed
5. the monitor files a rollback question: Rollback proposed

### Rules not checked
TypeOK, OnlyAPersonMakesLive, HeldTipNeverRenders, FailedHoldoutNeedsOverride, BudgetsHold, HeldIsNotLive, MonitorNeverChangesLive
After the first break, each TLC run stops at 100,000 distinct states. A run reached that bound before it checked these rules in every state.
