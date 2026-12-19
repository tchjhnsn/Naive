---- MODULE BoxObject ----
\* The box Durable Object's lifecycle while it runs one program (EE-344 spike).
\* Two stores live in the object's SQLite: the engine's journal (which activities are done) and the box's records.
\* ATOMIC = FALSE is the spike's shim: records sit in per-request /tmp and are copied to SQLite after the run,
\* while the journal commits as each activity completes. ATOMIC = TRUE is the port: VentureFs writes the records in
\* the same SQLite transaction as the activity's journal row.
EXTENDS Naturals

CONSTANTS ATOMIC
Acts == {1, 2}
VARIABLES life, req, run, journal, records, tmp
vars == <<life, req, run, journal, records, tmp>>

Init ==
  /\ life = "asleep"          \* asleep: no isolate holds the object (never started, hibernated or evicted)
  /\ req = "none"             \* none, running: a request is inside the object
  /\ run = "none"             \* none, open, waiting, done
  /\ journal = {}
  /\ records = {}
  /\ tmp = {}

\* A request arrives: the object wakes if asleep; the shim copies records from SQLite to /tmp.
Arrive ==
  /\ req = "none" /\ run # "done"
  /\ life' = "awake" /\ req' = "running"
  /\ tmp' = records
  /\ run' = IF run = "none" THEN "open" ELSE run
  /\ UNCHANGED <<journal, records>>

\* The program runs activity a. Replay skips an activity the journal already holds.
DoActivity(a) ==
  /\ req = "running" /\ run = "open" /\ a \notin journal
  /\ journal' = journal \cup {a}
  /\ IF ATOMIC THEN records' = records \cup {a} /\ tmp' = tmp
               ELSE tmp' = tmp \cup {a} /\ records' = records
  /\ UNCHANGED <<life, req, run>>

\* Every activity done: the run waits on a person (a DurableDeferred), then the shim copies /tmp back.
ReachWait ==
  /\ req = "running" /\ run = "open" /\ journal = Acts
  /\ run' = "waiting"
  /\ UNCHANGED <<life, req, journal, records, tmp>>

Finish ==
  /\ req = "running" /\ run # "open"
  /\ records' = IF ATOMIC THEN records ELSE tmp
  /\ req' = "none" /\ tmp' = {}
  /\ UNCHANGED <<life, run, journal>>

\* A person answers the wait in a later request.
Answer ==
  /\ req = "running" /\ run = "waiting"
  /\ run' = "done"
  /\ UNCHANGED <<life, req, journal, records, tmp>>

\* The isolate dies mid-request (deploy, memory limit, CPU limit, machine loss): /tmp and memory are gone.
Crash ==
  /\ life = "awake"
  /\ life' = "asleep" /\ req' = "none" /\ tmp' = {}
  /\ UNCHANGED <<run, journal, records>>

\* Idle and hibernatable: the object leaves memory between requests.
Hibernate ==
  /\ life = "awake" /\ req = "none"
  /\ life' = "asleep"
  /\ UNCHANGED <<req, run, journal, records, tmp>>

Done == run = "done" /\ req = "none" /\ UNCHANGED vars

Next == Arrive \/ (\E a \in Acts : DoActivity(a)) \/ ReachWait \/ Finish \/ Answer \/ Crash \/ Hibernate \/ Done

\* Between requests, every activity the journal calls done has its records in SQLite.
RecordsMatchJournal == req = "none" => journal \subseteq records
\* A person's answer never lands on a run whose work is lost.
TypeOK == life \in {"asleep", "awake"} /\ req \in {"none", "running"} /\ run \in {"none", "open", "waiting", "done"}
====
