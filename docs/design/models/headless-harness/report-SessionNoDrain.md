# Session

TLC reached 187 states and 363 steps. The chart draws 4 states and 5 arrows.
The chart does not draw 188 steps that stay in one chart state.

## EveryToolOutcomeKnown breaks
The shortest path has 2 steps:
0. Building context, about to ask the model
1. the model is asked [context fits the window]: Tool call at the router
2. a person cancels: Cancelled

## Rules that hold
WithinWindow, NoSteeringLost, NoDeadlock
