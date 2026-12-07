---- MODULE Roadmap ----
\* Worked path: the weekly product review leads to an approved, then public, product roadmap.
VARIABLES worker, scope, dec, reading, pub, live
vars == <<worker, scope, dec, reading, pub, live>>
Init == worker = "proposed" /\ scope = "none" /\ dec = "none" /\ reading = "missing" /\ pub = "none" /\ live = "missing"
PersonActivatesWorker == worker = "proposed" /\ worker' = "active" /\ UNCHANGED <<scope, dec, reading, pub, live>>
ReviewProposesScope == worker = "active" /\ scope = "none" /\ scope' = "proposed" /\ dec' = "open" /\ UNCHANGED <<worker, reading, pub, live>>
AgentDraftsRoadmap == worker = "active" /\ scope /= "none" /\ reading \in {"missing", "stale"} /\ reading' = "drafted" /\ UNCHANGED <<worker, scope, dec, pub, live>>
PersonApprovesRoadmap == reading = "drafted" /\ reading' = "approved" /\ UNCHANGED <<worker, scope, dec, pub, live>>
PersonCommitsScope == dec = "open" /\ dec' = "decided" /\ scope' = "committed" /\ reading' = (IF reading = "missing" THEN "missing" ELSE "stale") /\ live' = (IF live = "missing" THEN "missing" ELSE "stale") /\ UNCHANGED <<worker, pub>>
AgentBuildsPage == reading = "approved" /\ live \in {"missing", "stale"} /\ live' = "drafted" /\ pub' = (IF pub = "none" THEN "open" ELSE pub) /\ UNCHANGED <<worker, scope, dec, reading>>
PersonDecidesPublic == pub = "open" /\ pub' = "decided" /\ UNCHANGED <<worker, scope, dec, reading, live>>
Publish == live = "drafted" /\ pub = "decided" /\ reading = "approved" /\ scope = "committed" /\ live' = "published" /\ UNCHANGED <<worker, scope, dec, reading, pub>>
Done == live = "published" /\ UNCHANGED vars
Next == PersonActivatesWorker \/ ReviewProposesScope \/ AgentDraftsRoadmap \/ PersonApprovesRoadmap \/ PersonCommitsScope \/ AgentBuildsPage \/ PersonDecidesPublic \/ Publish \/ Done
Spec == Init /\ [][Next]_vars
CommittedNeedsDecision == scope = "committed" => dec = "decided"
PublishedNeedsAll == live = "published" => pub = "decided" /\ reading = "approved" /\ scope = "committed"
PageNeedsApprovedCopy == live = "drafted" => reading = "approved"
====
