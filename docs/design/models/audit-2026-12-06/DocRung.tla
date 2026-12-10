---- MODULE DocRung ----
\* Proposed kind: one rung of one document. Live only after the rung below is approved and a public-commitment decision is decided.
VARIABLES rung, decisionDecided, lastActor
vars == <<rung, decisionDecided, lastActor>>
Init == rung = "missing" /\ decisionDecided = FALSE /\ lastActor = "none"
AgentDrafts == rung \in {"missing","stale"} /\ rung' = "drafted" /\ lastActor' = "agent" /\ UNCHANGED decisionDecided
PersonApproves == rung = "drafted" /\ rung' = "approved" /\ lastActor' = "person" /\ UNCHANGED decisionDecided
SourceChanges == rung \in {"drafted","approved","published"} /\ rung' = "stale" /\ lastActor' = "system" /\ UNCHANGED decisionDecided
PersonDecidesPublic == decisionDecided = FALSE /\ decisionDecided' = TRUE /\ lastActor' = "person" /\ UNCHANGED rung
Publish == rung = "approved" /\ decisionDecided /\ rung' = "published" /\ lastActor' = "person" /\ UNCHANGED decisionDecided
Next == AgentDrafts \/ PersonApproves \/ SourceChanges \/ PersonDecidesPublic \/ Publish
PublishedNeedsDecision == rung = "published" => decisionDecided
ApprovedByPerson == [][rung' = "approved" /\ rung # "approved" => lastActor' = "person"]_vars
Spec == Init /\ [][Next]_vars
====
