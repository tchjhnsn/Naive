---------------------------- MODULE Worker ----------------------------
\* A hosted digital worker: its status, its worker token, and the sandbox the bridge
\* creates, stops and deletes for it. The bridge runs only when someone runs
\* `naive workers sandbox sync`, so the status moves first and the sandbox follows later.
EXTENDS Naturals, Sequences, FiniteSets

CONSTANTS MaxIds, CleanupRule, HalfFail   \* CleanupRule: "current" (the code before the fix) or "resume" (the fix: resume deletes the stopped sandbox, a half-failed create deletes its own); HalfFail: a create can fail after openshell made the sandbox

Ids == 1..MaxIds
Statuses == {"absent", "proposed", "active", "suspended", "ended"}

VARIABLES
  status,     \* the worker record's status
  pending,    \* sandbox actions the provenance log implies that the bridge has not applied yet
  shell,      \* at OpenShell: id -> "none" | "running" | "stopped" | "deleted"
  logged,     \* ids the bridge wrote to .naive/sandboxes.jsonl
  current,    \* the id the bridge's view holds (0 = none)
  token,      \* a person issued a token that is not revoked
  nextId

vars == <<status, pending, shell, logged, current, token, nextId>>

Init == /\ status = "absent" /\ pending = <<>> /\ shell = [i \in Ids |-> "none"]
        /\ logged = {} /\ current = 0 /\ token = FALSE /\ nextId = 1

Move(from, to, act) == /\ status = from /\ status' = to
                       /\ pending' = IF act = "none" THEN pending ELSE Append(pending, act)

Propose  == Move("absent", "proposed", "none") /\ UNCHANGED <<shell, logged, current, token, nextId>>
Activate == Move("proposed", "active", "create") /\ UNCHANGED <<shell, logged, current, token, nextId>>
Suspend  == Move("active", "suspended", "stop") /\ UNCHANGED <<shell, logged, current, token, nextId>>
Resume   == Move("suspended", "active", "create") /\ UNCHANGED <<shell, logged, current, token, nextId>>
\* End and expire both land on ended; ending revokes every token of the worker.
End == /\ status \in {"proposed", "active", "suspended"}
       /\ status' = "ended"
       /\ pending' = IF status = "proposed" THEN Append(pending, "delete") ELSE Append(pending, "delete")
       /\ token' = FALSE
       /\ UNCHANGED <<shell, logged, current, nextId>>

IssueToken == /\ status = "active" /\ ~token /\ token' = TRUE
              /\ UNCHANGED <<status, pending, shell, logged, current, nextId>>

\* The bridge applies the oldest pending action.
SyncCreate == /\ pending # <<>> /\ Head(pending) = "create" /\ nextId <= MaxIds
              /\ shell' = IF CleanupRule = "resume" /\ current # 0 /\ shell[current] = "stopped"
                            THEN [shell EXCEPT ![nextId] = "running", ![current] = "deleted"]
                            ELSE [shell EXCEPT ![nextId] = "running"]
              /\ logged' = logged \cup {nextId} /\ current' = nextId /\ nextId' = nextId + 1
              /\ pending' = Tail(pending) /\ UNCHANGED <<status, token>>

\* openshell sandbox create succeeds, then policy apply or provider attach fails.
\* The hook throws, nothing is logged, and the action stays pending for the next sync.
SyncCreateHalfFails == /\ pending # <<>> /\ Head(pending) = "create" /\ nextId <= MaxIds
              \* The fix: the hook deletes the sandbox it made before it reports the failure.
              /\ shell' = [shell EXCEPT ![nextId] = IF CleanupRule = "resume" THEN "deleted" ELSE "running"]
              /\ nextId' = nextId + 1
              /\ UNCHANGED <<status, pending, logged, current, token>>

SyncStop == /\ pending # <<>> /\ Head(pending) = "stop"
            /\ shell' = IF current # 0 THEN [shell EXCEPT ![current] = "stopped"] ELSE shell
            /\ pending' = Tail(pending) /\ UNCHANGED <<status, logged, current, token, nextId>>

SyncDelete == /\ pending # <<>> /\ Head(pending) = "delete"
              /\ shell' = IF current # 0 THEN [shell EXCEPT ![current] = "deleted"] ELSE shell
              /\ current' = 0
              /\ pending' = Tail(pending) /\ UNCHANGED <<status, logged, token, nextId>>

Done == ((pending = <<>> /\ status = "ended") \/ nextId > MaxIds) /\ UNCHANGED vars

Next == Propose \/ Activate \/ Suspend \/ Resume \/ End \/ IssueToken
        \/ SyncCreate \/ (HalfFail /\ SyncCreateHalfFails) \/ SyncStop \/ SyncDelete \/ Done

Settled == pending = <<>>

\* Rules
TokenUnrevokedOnlyBeforeEnd == token => status = "active" \/ status = "suspended"
EveryLiveSandboxIsLogged == \A i \in Ids : shell[i] \in {"running", "stopped"} => i \in logged
EndedLeavesNoSandbox == (Settled /\ status = "ended") => \A i \in Ids : shell[i] # "running" /\ shell[i] # "stopped"
AtMostOneRunning == Cardinality({i \in Ids : shell[i] = "running"}) <= 1

Bound == Len(pending) <= 4
=============================================================================
