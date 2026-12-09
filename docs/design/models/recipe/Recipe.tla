---- MODULE Recipe ----
\* One recipe (one route pattern) on recipes/<pattern> (packages/naive/src/router/recipes.ts): its live file, the
\* candidate an agent's keep holds for a person, the eval plan's two budgets, and the monitor's rollback decisions.
\*
\* Who acts. A person writes, accepts and decides. An agent writes; the evaluator scores the write inside it, so a keep
\* is the evaluator's verdict and never the agent's claim. "masked" is an agent whose call says person while its
\* process says an agent is acting (MENTURA_ACTOR, MENTURA_MODEL or another MENTURA_ACTOR_ID), the case accept
\* already refuses. The monitor is the evaluator's forward check; it only ever files a question.
\*
\* Fixes says which of the three repairs the code makes, so each bug path can be found alone. Without them it is the
\* code before the recipe kind (engine/kinds/recipe.ts), and each Shipped*.cfg leaves one out: an agent's keep is held only when the venture's gate
\* returns a draft verdict, so a gate that passes recipes/** for agents (a naive.config.json rule, or gate.packages
\* leaving out the evidence package) lets the keep land live ("hold"); a masked call writes live as a person
\* ("unmask"); and the monitor dedupes a rollback only by the pair (live, the recipe live before it), so a recipe that
\* goes live twice can carry two open rollback questions ("once"). With all three (Recipe.cfg) it is the code with the
\* kind's table asked at the ask: an agent's or a masked write is held whatever the gate says, and a propose-rollback
\* from a recipe whose live sha already has an open question has no row.
\*
\* Shas are small numbers and None is 0. A fail lands nothing and spends nothing, a stale base and a retry change
\* nothing, and a new plan is a person's act that resets the budgets; none of them is a step here.
EXTENDS Naturals, FiniteSets

CONSTANTS Shas, DevBudget, HoldoutBudget, Fixes

None == 0
Actors == {"person", "agent", "masked"}
MaybeSha == Shas \cup {None}
Pairs == Shas \X MaybeSha

VARIABLES
  live,        \* the live <pattern>.recipe.ts, or None
  held,        \* the held candidate that is the tip and is not live, or None
  prev,        \* the recipe live before the current one (None is the plain fold)
  logged,      \* whether the live recipe went live through the log (else the monitor is idle)
  liveBy,      \* who made the current live recipe live: none, person, agent or masked
  liveCheck,   \* the holdout bit the current live recipe went live on: none, pass or fail
  liveOver,    \* whether it went live over a failed holdout check
  devSpent,    \* dev evaluations spent under the plan (keeps and discards)
  checked,     \* each sha's holdout bit under the plan: unchecked, pass or fail
  props,       \* each rollback decision, keyed (live, previous): none, open or decided
  rendered,    \* the recipe the last signal pull rendered through, or None
  renderedBy   \* who made that recipe live

vars == <<live, held, prev, logged, liveBy, liveCheck, liveOver, devSpent, checked, props, rendered, renderedBy>>

Tip == IF held # None THEN held ELSE live
HoldoutSpent == Cardinality({s \in Shas : checked[s] # "unchecked"})
OpenFor(s) == {p \in MaybeSha : props[<<s, p>>] = "open"}

\* The recipe kind's status, as engine/kinds/recipe.ts derives it: a held tip first, then an open rollback question
\* naming the live sha, then live, else none.
Status == IF held # None THEN "held"
          ELSE IF live = None THEN "none"
          ELSE IF OpenFor(live) # {} THEN "rollback-proposed"
          ELSE "live"

\* Either nothing yet, or a recipe a person wrote with naive recipes init before the log (the monitor is idle on it).
Init == /\ live \in {None, 1} /\ held = None /\ prev = None /\ logged = FALSE
        /\ liveBy = (IF live = None THEN "none" ELSE "person") /\ liveCheck = "none" /\ liveOver = FALSE
        /\ devSpent = 0 /\ checked = [s \in Shas |-> "unchecked"] /\ props = [k \in Pairs |-> "none"]
        /\ rendered = None /\ renderedBy = "none"

GoesLive(c, by, bit, over) ==
  /\ live' = c /\ held' = None /\ prev' = live /\ logged' = TRUE
  /\ liveBy' = by /\ liveCheck' = bit /\ liveOver' = over

\* An experiment write (base = the tip, candidate c is not the tip) scored keep or discard, which spends one dev
\* evaluation. The gate is asked first and may pass or hold an agent's write; a refusal spends nothing (no step).
Write(a, c, v, g) ==
  /\ c # Tip /\ devSpent < DevBudget
  /\ devSpent' = devSpent + 1
  /\ LET asPerson == IF "unmask" \in Fixes THEN a = "person" ELSE a \in {"person", "masked"}
         lands    == v = "keep" \/ (v = "discard" /\ asPerson)
         toLive   == lands /\ (asPerson \/ ("hold" \notin Fixes /\ a # "person" /\ g = "pass"))
     IN IF toLive THEN GoesLive(c, a, "none", FALSE) /\ UNCHANGED <<checked, props, rendered, renderedBy>>
        ELSE IF lands
             \* Held: a candidate equal to the live recipe is the tip and live at once, so nothing is held.
             THEN held' = (IF c = live THEN None ELSE c)
                  /\ UNCHANGED <<live, prev, logged, liveBy, liveCheck, liveOver, checked, props, rendered, renderedBy>>
             ELSE UNCHANGED <<live, held, prev, logged, liveBy, liveCheck, liveOver, checked, props, rendered, renderedBy>>

\* "/\ TRUE" keeps TLC from naming all three steps Write.
AgentWrites == \E c \in Shas, v \in {"keep", "discard"}, g \in {"draft", "pass"} : Write("agent", c, v, g) /\ TRUE
MaskedWrites == \E c \in Shas, v \in {"keep", "discard"}, g \in {"draft", "pass"} : Write("masked", c, v, g) /\ TRUE
PersonWrites == \E c \in Shas, v \in {"keep", "discard"} : Write("person", c, v, "draft") /\ TRUE

\* A person accepts the held tip. A tip checked under the plan reuses its bit and spends nothing; otherwise one holdout
\* check is spent, while the budget lasts. pass goes live; fail goes live only over it.
PersonAccepts ==
  /\ held # None
  /\ \E over \in BOOLEAN, r \in {"pass", "fail"} :
       /\ IF checked[held] # "unchecked" THEN r = checked[held] /\ UNCHANGED checked
          ELSE HoldoutSpent < HoldoutBudget /\ checked' = [checked EXCEPT ![held] = r]
       /\ IF r = "pass" \/ over THEN GoesLive(held, "person", r, r = "fail")
          ELSE UNCHANGED <<live, held, prev, logged, liveBy, liveCheck, liveOver>>
       /\ UNCHANGED <<devSpent, props, rendered, renderedBy>>
       /\ (checked' # checked \/ live' # live)

\* The forward check finds the live recipe worse than the one before it and files one open rollback decision.
\* Nothing else: the monitor never touches the live recipe or the tip. A recipe never scores worse than itself.
MonitorProposes ==
  /\ live # None /\ logged /\ prev # live
  /\ props[<<live, prev>>] = "none"
  /\ ("once" \notin Fixes \/ OpenFor(live) = {})
  /\ props' = [props EXCEPT ![<<live, prev>>] = "open"]
  /\ UNCHANGED <<live, held, prev, logged, liveBy, liveCheck, liveOver, devSpent, checked, rendered, renderedBy>>

\* A person decides a rollback question. Rolling back is then a person's own write, which PersonWrites covers.
PersonDecides == \E k \in Pairs :
  /\ props[k] = "open" /\ props' = [props EXCEPT ![k] = "decided"]
  /\ UNCHANGED <<live, held, prev, logged, liveBy, liveCheck, liveOver, devSpent, checked, rendered, renderedBy>>

\* The signal pull renders the pattern through its live recipe (engine/recipes/render.ts liveRecipes), never a draft.
PullRenders ==
  /\ rendered' = live /\ renderedBy' = liveBy /\ (rendered # live \/ renderedBy # liveBy)
  /\ UNCHANGED <<live, held, prev, logged, liveBy, liveCheck, liveOver, devSpent, checked, props>>

Next == AgentWrites \/ MaskedWrites \/ PersonWrites \/ PersonAccepts \/ MonitorProposes \/ PersonDecides \/ PullRenders

Spec == Init /\ [][Next]_vars

\* Rules
TypeOK == /\ live \in MaybeSha /\ held \in MaybeSha /\ prev \in MaybeSha /\ logged \in BOOLEAN
          /\ liveBy \in {"none"} \cup Actors /\ liveCheck \in {"none", "pass", "fail"} /\ liveOver \in BOOLEAN
          /\ devSpent \in 0..DevBudget /\ checked \in [Shas -> {"unchecked", "pass", "fail"}]
          /\ props \in [Pairs -> {"none", "open", "decided"}] /\ rendered \in MaybeSha
          /\ renderedBy \in {"none"} \cup Actors
\* Only a person makes a recipe live: their own write, or their accept of a held tip.
OnlyAPersonMakesLive == liveBy \in {"none", "person"}
\* A held tip never renders: the pull renders only a recipe a person made live.
HeldTipNeverRenders == renderedBy \in {"none", "person"}
\* A failed holdout check goes live only over it, by a person.
FailedHoldoutNeedsOverride == liveCheck = "fail" => (liveOver /\ liveBy = "person")
\* At most one open rollback question names a live sha.
OneOpenRollbackPerLive == \A s \in Shas : Cardinality(OpenFor(s)) <= 1
\* The plan's budgets never run past their counts, so what is left never goes negative.
BudgetsHold == devSpent <= DevBudget /\ HoldoutSpent <= HoldoutBudget
\* The held tip is never the live recipe: held means a person still has to accept it.
HeldIsNotLive == held # None => held # live
\* The chart leaves the pull out (Chart.cfg): it changes no status, and drawing it would double every state.
NoPull == rendered = None

\* The monitor never changes the live recipe or the tip.
MonitorNeverChangesLive == [][MonitorProposes => UNCHANGED <<live, held, liveBy>>]_vars
====
