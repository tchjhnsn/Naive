---------------------------- MODULE Copy ----------------------------
(* The copy gate and the publish build: packages/naive/src/functions/marketing-and-sales/marketing/copy.ts
   and publish-build.ts. One decision per element (copy-<element>), the one-shot decision, a sitemap that may
   plan a new section, and one build that runs the copy gate at stage 0 and writes its record at stage 5.
   Fix = FALSE is the code as it was; Fix = TRUE is the fix. *)
EXTENDS FiniteSets

CONSTANTS Elems, Start, Fix

VARIABLES
  plan,    \* the elements the sitemap plans
  rec,     \* rec[e]: "none" or "live" (marketing/message/<e>.json)
  dec,     \* dec[e]: status of the element's current decision
  os,      \* site-copy-one-shot: "none", "decided" (answer one-shot) or "open" (reopened)
  bphase,  \* the build: "idle", or "building" (stage 0 passed, the builders run)
  snap,    \* what stage 0 saw: [mode, unapproved]
  recd     \* the last build record, with the truth at the moment it was written

vars == <<plan, rec, dec, os, bphase, snap, recd>>

DecS == {"none", "open", "decided", "merged", "withdrawn"}
NoRec == [mode |-> "none", approved |-> FALSE, tmode |-> "none", tunapproved |-> {}]

\* copy.ts stateOf: live when the record is there, undecided when a decision is open over it, else missing.
State(e) == IF rec[e] = "live" THEN "live" ELSE IF dec[e] = "open" THEN "undecided" ELSE "missing"
Unapproved == {e \in plan : State(e) # "live"}
Mode == IF os = "decided" THEN "one-shot" ELSE "per-element"
\* copy.ts gate: one-shot passes; otherwise every planned element is live.
GateOK == Mode = "one-shot" \/ Unapproved = {}

Init ==
  /\ plan = Start
  /\ rec = [e \in Elems |-> "none"]
  /\ dec = [e \in Elems |-> "none"]
  /\ os = "none"
  /\ bphase = "idle"
  /\ snap = [mode |-> "none", unapproved |-> {}]
  /\ recd = NoRec

\* naive copy draft --propose on element e: a decision is filed, or an open one takes candidates.
\* As it was: an existing decision of any status is kept by its fixed id, and addCandidate refuses one that is
\* not open, so a withdrawn or decided decision leaves the element where it was. Fixed: a withdrawn decision
\* gets a fresh one (copy-<e>-2) when the element is named with --element, which Draft(e) models, and a
\* decided one is left for mentura merge.
Draft(e) ==
  /\ e \in plan /\ State(e) \in {"missing", "undecided"}
  /\ IF dec[e] \in {"none", "open"} \/ (Fix /\ dec[e] = "withdrawn")
       THEN dec' = [dec EXCEPT ![e] = "open"]
       ELSE UNCHANGED dec
  /\ UNCHANGED <<plan, rec, os, bphase, snap, recd>>

\* A person decides (the decision door refuses an agent).
Decide(e) == dec[e] = "open" /\ dec' = [dec EXCEPT ![e] = "decided"] /\ UNCHANGED <<plan, rec, os, bphase, snap, recd>>
\* mentura merge writes the chosen candidate's body as the record.
Merge(e) == dec[e] = "decided" /\ dec' = [dec EXCEPT ![e] = "merged"] /\ rec' = [rec EXCEPT ![e] = "live"]
            /\ UNCHANGED <<plan, os, bphase, snap, recd>>
\* mentura withdraw: a person declines the question and every option on it.
Withdraw(e) == dec[e] = "open" /\ dec' = [dec EXCEPT ![e] = "withdrawn"] /\ UNCHANGED <<plan, rec, os, bphase, snap, recd>>
\* mentura reopen: the record stays where it is.
Reopen(e) == dec[e] \in {"decided", "merged"} /\ dec' = [dec EXCEPT ![e] = "open"] /\ UNCHANGED <<plan, rec, os, bphase, snap, recd>>

\* naive copy one-shot --by <person>, and mentura reopen site-copy-one-shot.
OneShot == os # "decided" /\ os' = "decided" /\ UNCHANGED <<plan, rec, dec, bphase, snap, recd>>
ReopenOneShot == os = "decided" /\ os' = "open" /\ UNCHANGED <<plan, rec, dec, bphase, snap, recd>>

\* The site planner adds a section to the sitemap (mentura operations/marketing/sitemap run).
AddSection(e) == e \notin plan /\ plan' = plan \cup {e} /\ UNCHANGED <<rec, dec, os, bphase, snap, recd>>

\* publish-build.ts stage 0: the copy gate.
BuildGate == bphase = "idle" /\ GateOK
             /\ bphase' = "building" /\ snap' = [mode |-> Mode, unapproved |-> Unapproved]
             /\ UNCHANGED <<plan, rec, dec, os, recd>>
\* publish-build.ts stage 5: the record. As it was, it writes what stage 0 saw. Fixed, it reads the gate
\* again and refuses when the gate fails or says anything other than what stage 0 saw.
BuildRecord ==
  /\ bphase = "building" /\ bphase' = "idle"
  /\ IF Fix /\ ~(GateOK /\ Mode = snap.mode /\ Unapproved = snap.unapproved)
       THEN UNCHANGED recd
       ELSE recd' = [mode |-> snap.mode, approved |-> snap.unapproved = {}, tmode |-> Mode, tunapproved |-> Unapproved]
  /\ UNCHANGED <<plan, rec, dec, os, snap>>

Next ==
  \/ \E e \in Elems : Draft(e) \/ Decide(e) \/ Merge(e) \/ Withdraw(e) \/ Reopen(e) \/ AddSection(e)
  \/ OneShot \/ ReopenOneShot \/ BuildGate \/ BuildRecord

Spec == Init /\ [][Next]_vars

TypeOK == plan \subseteq Elems /\ rec \in [Elems -> {"none", "live"}] /\ dec \in [Elems -> DecS]
          /\ os \in {"none", "decided", "open"} /\ bphase \in {"idle", "building"}

\* The build record tells the truth at the moment it is written: its mode is the mode then in force, an
\* approved build has no unapproved element, and a per-element build has every planned element live.
RecordTrue == recd.mode # "none" =>
  /\ recd.mode = recd.tmode
  /\ (recd.approved => recd.tunapproved = {})
  /\ (recd.mode = "per-element" => recd.tunapproved = {})

\* What the gate tells a person to do for a planned element with no record can be done: missing names
\* naive copy draft, which must move it. Fixed, the gate names mentura merge for an element whose decision
\* is decided and not merged, and draft files a fresh decision over a withdrawn one.
AdviceWorks == \A e \in plan : State(e) = "missing" =>
  IF Fix /\ dec[e] = "decided" THEN TRUE
  ELSE dec[e] \in {"none", "open"} \/ (Fix /\ dec[e] = "withdrawn")
=============================================================================
