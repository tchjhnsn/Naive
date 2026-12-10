# Session

TLC reached 237 states and 469 steps. The chart draws 5 states and 8 arrows.
The chart does not draw 207 steps that stay in one chart state.

## NoSteeringLost breaks
The shortest path has 6 steps:
0. Building context, about to ask the model
1. the model is asked [context fits the window]: Tool call at the router
2. the router answers: Building context, about to ask the model
3. the model is asked [context fits the window]: Tool call at the router
4. a person sends a steering message: Tool call at the router
5. the router answers: Building context, about to ask the model
6. the harness compacts the context: Building context, about to ask the model

## Rules that hold
WithinWindow, EveryToolOutcomeKnown, NoDeadlock
