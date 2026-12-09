---------------------------- MODULE DecisionRace ----------------------------
\* Two people working one decision record at once, as packages/naive/src/engine/decisions.ts does it.
\* Decision.tla is one actor; this module splits each door into its read and its write, because every
\* door loads the record, decides from what it loaded and writes later. The doors modelled are approve
\* (decide on an open record, revise on a decided one, which keeps the decided version in versions) and
\* merge, which writes each target of applies_to and then the decision with merged set, and may crash
\* between them. Every write of the record bumps w, which stands for the record's bytes (its blob sha).
\*
\* Cas = FALSE models the code before this change: a door writes whatever it built from its read.
\* Cas = TRUE models the fix: writeRecordEffect takes the record's lock, compares the bytes the door read
\* (base) with the bytes on disk and writes only when they are the same, else it fails with
\* VersionConflict and writes nothing; merge holds that lock from the compare through its target writes
\* to the flag write. A crash drops the lock, because a dead holder's lock is stolen (lockFile).
\*
\* Routers are the people whose door is the router's own write of the decision record (mentura decisions/<id>
\* write, PUT over the HTTP API): it too reads the record (the decision kind's admission) and writes later.
\* RouterCas = FALSE models the router before its fix: it took only the filesystem connector's lock beside the
\* file, not the record's lock under .naive/locks/, and compared nothing. RouterCas = TRUE models the fix: the
\* router passes the blob sha of the bytes its admission read as the write's base, under the record's lock.
EXTENDS Naturals, FiniteSets

CONSTANTS People, Mergers, Answers, Targets, MaxVersion, MaxCrash, Cas, Routers, RouterCas

\* Whether a person's door compares on write and waits for the record's lock.
CasOf(p) == IF p \in Routers THEN RouterCas ELSE Cas

None == "none"

VARIABLES rec,       \* the decision record on disk: [ver, st, ans, kept, merged, w]
          tgt,       \* what each target of applies_to holds
          pc,        \* each person's door: "idle" or "read"
          loc,       \* the record a person's door loaded
          want,      \* the answer a person gives
          mpc,       \* each merge: "idle", "read" (loaded, lock not yet taken) or "targets"
          mloc,      \* the record a merge loaded
          mdone,     \* the targets a merge has written this run
          lock,      \* who holds the record's lock: a merger or None (a person's write takes it atomically)
          reported,  \* every [v, a] a door reported ok: the person was told their answer is version v
          crashes

vars == <<rec, tgt, pc, loc, want, mpc, mloc, mdone, lock, reported, crashes>>

Init0 == [ver |-> 1, st |-> "open", ans |-> None, kept |-> {}, merged |-> 0, w |-> 0]

Init == /\ rec = Init0
        /\ tgt = [t \in Targets |-> None]
        /\ pc = [p \in People |-> "idle"] /\ loc = [p \in People |-> Init0] /\ want = [p \in People |-> None]
        /\ mpc = [q \in Mergers |-> "idle"] /\ mloc = [q \in Mergers |-> Init0] /\ mdone = [q \in Mergers |-> {}]
        /\ lock = None /\ reported = {} /\ crashes = 0

\* approve, its read: load the record.
PRead(p, a) == /\ pc[p] = "idle"
               /\ pc' = [pc EXCEPT ![p] = "read"] /\ loc' = [loc EXCEPT ![p] = rec] /\ want' = [want EXCEPT ![p] = a]
               /\ UNCHANGED <<rec, tgt, mpc, mloc, mdone, lock, reported, crashes>>

\* approve, its write: decide on an open record, revise (nextVersion keeps the decided version) on a decided one.
\* With compare on write (CasOf) the write waits for the lock and is refused when the bytes moved since the read.
PWrite(p) ==
  LET l == loc[p]
      a == want[p]
      valid == l.st = "open" \/ (l.st = "decided" /\ a /= l.ans /\ l.ver < MaxVersion)
      out == IF l.st = "open"
             THEN [l EXCEPT !.st = "decided", !.ans = a, !.w = rec.w + 1]
             ELSE [l EXCEPT !.ver = l.ver + 1, !.ans = a, !.kept = l.kept \cup {[v |-> l.ver, a |-> l.ans]}, !.merged = 0, !.w = rec.w + 1]
  IN /\ pc[p] = "read"
     /\ (CasOf(p) => lock = None)
     /\ pc' = [pc EXCEPT ![p] = "idle"]
     /\ IF ~valid \/ (CasOf(p) /\ l.w /= rec.w)
        THEN UNCHANGED <<rec, reported>>
        ELSE /\ rec' = out
             /\ reported' = reported \cup {[v |-> out.ver, a |-> a]}
     /\ UNCHANGED <<tgt, loc, want, mpc, mloc, mdone, lock, crashes>>

\* merge, its read: load a decided record whose version is not merged yet.
MRead(q) == /\ mpc[q] = "idle" /\ rec.st = "decided" /\ rec.merged /= rec.ver
            /\ mloc' = [mloc EXCEPT ![q] = rec] /\ mdone' = [mdone EXCEPT ![q] = {}]
            /\ mpc' = [mpc EXCEPT ![q] = IF Cas THEN "read" ELSE "targets"]
            /\ UNCHANGED <<rec, tgt, pc, loc, want, lock, reported, crashes>>

\* merge under Cas: take the lock and compare first, so a stale merge writes nothing.
MLock(q) == /\ Cas /\ mpc[q] = "read" /\ lock = None
            /\ IF mloc[q].w = rec.w
               THEN lock' = q /\ mpc' = [mpc EXCEPT ![q] = "targets"]
               ELSE UNCHANGED lock /\ mpc' = [mpc EXCEPT ![q] = "idle"]
            /\ UNCHANGED <<rec, tgt, pc, loc, want, mloc, mdone, reported, crashes>>

\* merge writes one target with the answer of the version it loaded.
MTarget(q, t) == /\ mpc[q] = "targets" /\ t \notin mdone[q]
                 /\ tgt' = [tgt EXCEPT ![t] = mloc[q].ans] /\ mdone' = [mdone EXCEPT ![q] = @ \cup {t}]
                 /\ UNCHANGED <<rec, pc, loc, want, mpc, mloc, lock, reported, crashes>>

\* merge writes the decision it loaded with merged set, and lets the lock go.
MFlag(q) == /\ mpc[q] = "targets" /\ mdone[q] = Targets
            /\ rec' = [mloc[q] EXCEPT !.merged = mloc[q].ver, !.w = rec.w + 1]
            /\ mpc' = [mpc EXCEPT ![q] = "idle"] /\ lock' = IF lock = q THEN None ELSE lock
            /\ UNCHANGED <<tgt, pc, loc, want, mloc, mdone, reported, crashes>>

\* The process dies between its target writes and its flag write. Its lock is stolen as a dead holder's.
MCrash(q) == /\ mpc[q] = "targets" /\ crashes < MaxCrash
             /\ mpc' = [mpc EXCEPT ![q] = "idle"] /\ lock' = IF lock = q THEN None ELSE lock
             /\ crashes' = crashes + 1
             /\ UNCHANGED <<rec, tgt, pc, loc, want, mloc, mdone, reported>>

Next == \/ \E p \in People : PWrite(p) \/ \E a \in Answers : PRead(p, a)
        \/ \E q \in Mergers : MRead(q) \/ MLock(q) \/ MFlag(q) \/ MCrash(q) \/ \E t \in Targets : MTarget(q, t)

Spec == Init /\ [][Next]_vars

\* Someone runs merge again until it says merged, and a door that has read goes on to write.
LiveSpec == Spec /\ \A q \in Mergers : (WF_vars(MRead(q)) /\ WF_vars(MLock(q)) /\ WF_vars(MFlag(q)) /\ WF_vars(\E t \in Targets : MTarget(q, t)))
                 /\ \A p \in People : WF_vars(PWrite(p))

\* Without the compare, stale writes can put an old version back again and again, so the broken run is bounded.
Bound == rec.w <= 2 * MaxVersion + 2

\* Every decide or revise a door reported ok is the current answer or kept in versions.
NoLostDecision == \A r \in reported : (rec.ver = r.v /\ rec.ans = r.a) \/ r \in rec.kept
\* merged names the current version only once every target holds that version's answer.
MergedMeansWritten == (rec.st = "decided" /\ rec.merged = rec.ver) => \A t \in Targets : tgt[t] = rec.ans
\* A merge cut short by a crash and run again ends with the decision merged and every target written.
Converges == <>[](rec.st = "decided" => (rec.merged = rec.ver /\ \A t \in Targets : tgt[t] = rec.ans))
=============================================================================
