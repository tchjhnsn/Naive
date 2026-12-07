---------------------------- MODULE Decision ----------------------------
\* One decision record from proposal to merge, as packages/naive/src/engine/decisions.ts moves it:
\* approve (decide and revise), withdraw, withdraw --option, option add, reopen, rollback and merge,
\* with an agent's attempt to settle held as a draft. Fix = FALSE models the code before this change,
\* where rollback restored an earlier version whatever the current status and whatever had happened to
\* the candidate its answer names. Fix = TRUE models the fix: rollback asks the decision table first, so
\* a withdrawn decision stays withdrawn, and refuses an answer that names a withdrawn candidate.
EXTENDS Naturals, FiniteSets

CONSTANTS Cands, MaxVersion, Fix

None == "none"
Statuses == {"open", "deferred", "decided", "withdrawn"}

VARIABLES status,     \* the decision record's status
          answer,     \* the answer: a candidate id or None
          version,    \* the record's version
          versions,   \* the kept versions: records [v, st, ans], as nextVersion snapshots them
          gone,       \* candidates a person withdrew (kept in the record, not live)
          merged,     \* the version merge last wrote, or 0 (nextVersion drops merged)
          target,     \* what the decided record holds after merges: a candidate's body, a label, or None
          settler,    \* who moved the status to decided last: "person" or "none"
          wasGone,    \* the decision has been withdrawn at some point
          held        \* an agent's settle waits as a draft

vars == <<status, answer, version, versions, gone, merged, target, settler, wasGone, held>>

Init == /\ status = "open" /\ answer = None /\ version = 1 /\ versions = {}
        /\ gone = {} /\ merged = 0 /\ target = None /\ settler = "none"
        /\ wasGone = FALSE /\ held = FALSE

\* nextVersion: the current version is kept in versions and the number raised; merged is dropped.
Snap == [v |-> version, st |-> status, ans |-> answer]
Bump == /\ versions' = versions \cup {Snap} /\ version' = version + 1 /\ merged' = 0

\* approve on an open or deferred decision: decide, same version.
Decide(c) == /\ status \in {"open", "deferred"} /\ c \notin gone
             /\ status' = "decided" /\ answer' = c /\ settler' = "person"
             /\ UNCHANGED <<version, versions, gone, merged, target, wasGone, held>>

\* approve on a decided decision with a new answer: revise, as the next version.
Revise(c) == /\ status = "decided" /\ c /= answer /\ c \notin gone
             /\ answer' = c /\ settler' = "person" /\ Bump
             /\ UNCHANGED <<status, gone, target, wasGone, held>>

\* An agent's write that decides, revises, withdraws or reopens is held for a person (decisionAdmission).
AgentSettle == /\ held' = TRUE
               /\ UNCHANGED <<status, answer, version, versions, gone, merged, target, settler, wasGone>>

Defer  == /\ status = "open" /\ status' = "deferred"
          /\ UNCHANGED <<answer, version, versions, gone, merged, target, settler, wasGone, held>>
Resume == /\ status = "deferred" /\ status' = "open"
          /\ UNCHANGED <<answer, version, versions, gone, merged, target, settler, wasGone, held>>

Withdraw == /\ status \in {"open", "deferred"}
            /\ status' = "withdrawn" /\ wasGone' = TRUE
            /\ UNCHANGED <<answer, version, versions, gone, merged, target, settler, held>>

\* withdraw --option: refused on a withdrawn decision and for the current answer.
WithdrawOption(c) == /\ status /= "withdrawn" /\ c /= answer /\ c \notin gone
                     /\ gone' = gone \cup {c}
                     /\ UNCHANGED <<status, answer, version, versions, merged, target, settler, wasGone, held>>

\* option add of a withdrawn id by a person, on an open or deferred decision.
PutBack(c) == /\ status \in {"open", "deferred"} /\ c \in gone
              /\ gone' = gone \ {c}
              /\ UNCHANGED <<status, answer, version, versions, merged, target, settler, wasGone, held>>

Reopen == /\ status = "decided"
          /\ status' = "open" /\ answer' = None /\ Bump
          /\ UNCHANGED <<gone, target, settler, wasGone, held>>

\* rollback: an earlier decided version made current again, as a new version.
Rollback(s) == /\ s \in versions /\ s.st = "decided"
               /\ Fix => (status /= "withdrawn" /\ s.ans \notin gone)
               /\ status' = "decided" /\ answer' = s.ans /\ settler' = "person" /\ Bump
               /\ UNCHANGED <<gone, target, wasGone, held>>

\* merge: candidateFor finds only a live candidate; a withdrawn one falls through to its id as a label.
Merge == /\ status = "decided" /\ merged /= version
         /\ target' = IF answer \in gone THEN <<"label", answer>> ELSE answer
         /\ merged' = version
         /\ UNCHANGED <<status, answer, version, versions, gone, settler, wasGone, held>>

Next == \/ \E c \in Cands : Decide(c) \/ Revise(c) \/ WithdrawOption(c) \/ PutBack(c)
        \/ \E s \in versions : Rollback(s)
        \/ AgentSettle \/ Defer \/ Resume \/ Withdraw \/ Reopen \/ Merge

Spec == Init /\ [][Next]_vars

Bound == version <= MaxVersion

\* The code's promises.
TypeOK == status \in Statuses /\ answer \in Cands \cup {None} /\ gone \subseteq Cands
\* withdrawn is absorbing: nothing reopens a withdrawn question.
WithdrawnAbsorbing == wasGone => status = "withdrawn"
\* Only a person settles: every decided status was set by a person, and an agent's attempt changed nothing.
OnlyPersonSettles == status = "decided" => settler = "person"
\* The answer is never left naming an idea no longer on the table.
AnswerLive == status = "decided" => answer \notin gone
\* A merged version wrote the chosen candidate itself, never its id as a label.
MergeWritesChosen == (status = "decided" /\ merged = version) => target = answer
\* A reopen or revision keeps every earlier version, so rollback can restore it.
VersionsKept == \A n \in 1..(version - 1) : \E s \in versions : s.v = n
=============================================================================
