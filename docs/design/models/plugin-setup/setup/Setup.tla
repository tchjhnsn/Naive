---- MODULE Setup ----
\* The plugin front door, from install to hosted work.
\* An existing project's files become records only after a person decides each migrate decision.
VARIABLES st, existing, importedBy
vars == <<st, existing, importedBy>>
Init == st = "notInstalled" /\ existing \in BOOLEAN /\ importedBy = "nobody"
PersonInstalls == st = "notInstalled" /\ st' = "installed" /\ UNCHANGED <<existing, importedBy>>
Scaffold == st = "installed" /\ ~existing /\ st' = "ready" /\ UNCHANGED <<existing, importedBy>>
AgentReadsProject == st = "installed" /\ existing /\ st' = "importReview" /\ UNCHANGED <<existing, importedBy>>
PersonDecidesImport == st = "importReview" /\ st' = "ready" /\ importedBy' = "person" /\ UNCHANGED existing
PersonLinksHost == st = "ready" /\ st' = "linked" /\ UNCHANGED <<existing, importedBy>>
HostedWorkerRuns == st = "linked" /\ st' = "working" /\ UNCHANGED <<existing, importedBy>>
PackageComesBack == st = "working" /\ st' = "linked" /\ UNCHANGED <<existing, importedBy>>
Next == PersonInstalls \/ Scaffold \/ AgentReadsProject \/ PersonDecidesImport \/ PersonLinksHost \/ HostedWorkerRuns \/ PackageComesBack
Spec == Init /\ [][Next]_vars
ImportNeedsPerson == (existing /\ st \in {"ready", "linked", "working"}) => importedBy = "person"
====
