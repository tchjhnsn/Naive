# BoxObject

TLC reached 44 states and 91 steps. The chart draws 9 states and 14 arrows.
The chart does not draw 13 steps that stay in one chart state.

## RecordsMatchJournal breaks
The shortest path has 3 steps:
0. Asleep (hibernated or evicted) / No run
1. a request arrives: Handling a request / Run open
2. an activity completes: Handling a request / Run open
3. the isolate dies: Asleep (hibernated or evicted) / Run open

## Rules that hold
TypeOK, NoDeadlock
