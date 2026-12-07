---- MODULE Document ----
\* One document kind, two rungs: the reading copy and the live page.
\* A rung is built only once the rung below is approved. A bound record changing makes it stale.
\* Live needs a decided public-commitment decision.
VARIABLES reading, live, pub
vars == <<reading, live, pub>>
Init == reading = "missing" /\ live = "missing" /\ pub = "none"
AgentDrafts == reading \in {"missing", "stale"} /\ reading' = "drafted" /\ UNCHANGED <<live, pub>>
PersonApproves == reading = "drafted" /\ reading' = "approved" /\ UNCHANGED <<live, pub>>
BoundRecordChanges == reading = "approved" /\ reading' = "stale" /\ live' = (IF live = "missing" THEN "missing" ELSE "stale") /\ UNCHANGED pub
AgentBuildsLive == reading = "approved" /\ live \in {"missing", "stale"} /\ live' = "drafted" /\ UNCHANGED <<reading, pub>>
PersonApprovesLive == live = "drafted" /\ live' = "approved" /\ UNCHANGED <<reading, pub>>
PublicDecisionOpens == pub = "none" /\ live = "approved" /\ pub' = "open" /\ UNCHANGED <<reading, live>>
PersonDecidesPublic == pub = "open" /\ pub' = "decided" /\ UNCHANGED <<reading, live>>
Publish == live = "approved" /\ pub = "decided" /\ live' = "published" /\ UNCHANGED <<reading, pub>>
Next == AgentDrafts \/ PersonApproves \/ BoundRecordChanges \/ AgentBuildsLive \/ PersonApprovesLive \/ PublicDecisionOpens \/ PersonDecidesPublic \/ Publish
Spec == Init /\ [][Next]_vars
LadderHolds == live \in {"drafted", "approved", "published"} => reading = "approved"
PublishedNeedsDecision == live = "published" => pub = "decided"
====
