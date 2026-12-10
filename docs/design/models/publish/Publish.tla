---- MODULE Publish ----
\* One channel of one business: a built artifact goes live on a host only through a person's
\* decided public-commitment decision, a deploy, and a check that the host serves those exact bytes.
\* Shas are 1..MaxSha; 0 means nothing. The host may fail a deploy silently (it keeps serving the old bytes),
\* and the process may crash at any step and resume.
EXTENDS Naturals
CONSTANTS MaxSha, Verified
VARIABLES built, decided, pub, target, live, served, prev
vars == <<built, decided, pub, target, live, served, prev>>
Shas == 1..MaxSha
Init == built = 1 /\ decided = 0 /\ pub = "unpublished" /\ target = 0 /\ live = 0 /\ served = 0 /\ prev = 0

\* An agent rebuilds the artifact from changed records. A live page goes stale; a request in flight is dropped.
AfterRebuild == IF pub = "live" THEN "stale"
                ELSE IF pub = "requested" THEN (IF live = 0 THEN "unpublished" ELSE "stale")
                ELSE pub
Rebuild == built < MaxSha /\ built' = built + 1 /\ pub' = AfterRebuild
  /\ UNCHANGED <<decided, target, live, served, prev>>
\* A person asks to publish the built bytes: a decision opens, naming that sha.
PersonRequests == ((pub \in {"unpublished", "stale"} /\ built # live) \/ pub = "failed")
  /\ pub' = "requested" /\ target' = built /\ UNCHANGED <<built, decided, live, served, prev>>
\* Only a person decides, and only for the sha the request names.
PersonDecides == pub = "requested" /\ decided # target /\ decided' = target /\ UNCHANGED <<built, pub, target, live, served, prev>>
StartDeploy == pub = "requested" /\ decided = target /\ (target = built \/ target = prev \/ target = live)
  /\ pub' = "deploying" /\ UNCHANGED <<built, decided, target, live, served, prev>>
\* The host answers: it serves the target now, or it failed and serves what it served before.
HostServes == pub = "deploying" /\ served' = target /\ UNCHANGED <<built, decided, pub, target, live, prev>>
HostFailsQuietly == pub = "deploying" /\ UNCHANGED vars
\* The check reads what the host serves. Only an exact match is live.
VerifyMatches == pub = "deploying" /\ (Verified => served = target)
  /\ pub' = "live" /\ prev' = (IF live # target THEN live ELSE prev) /\ live' = target
  /\ UNCHANGED <<built, decided, target, served>>
VerifyFails == pub = "deploying" /\ served # target /\ pub' = "failed" /\ UNCHANGED <<built, decided, target, live, served, prev>>
\* Rollback: a person puts the previous version back, under the same check. After a failed deploy the host may
\* serve the new bytes, a part of them or nothing, so a rollback there puts back the version last verified live.
RollbackTo == IF pub = "failed" THEN live ELSE prev
PersonRollsBack == ((pub \in {"live", "stale"} /\ prev # 0) \/ (pub = "failed" /\ live # 0))
  /\ decided' = RollbackTo /\ pub' = "requested" /\ target' = RollbackTo /\ UNCHANGED <<built, live, served, prev>>
Done == pub = "live" /\ built = MaxSha /\ prev = 0 /\ UNCHANGED vars
\* At rest: live on the last build, nothing more to do.
AtRest == pub = "live" /\ built = MaxSha /\ UNCHANGED vars

Next == Rebuild \/ PersonRequests \/ PersonDecides \/ StartDeploy \/ HostServes \/ HostFailsQuietly
  \/ VerifyMatches \/ VerifyFails \/ PersonRollsBack \/ Done \/ AtRest
Spec == Init /\ [][Next]_vars

\* What the manifest calls live is what the host serves.
LiveIsServed == pub = "live" => served = live
\* Nothing goes live without a person's decision for exactly those bytes.
LiveWasDecided == pub = "live" => decided = live
TypeOK == pub \in {"unpublished", "requested", "deploying", "live", "stale", "failed"}
====
