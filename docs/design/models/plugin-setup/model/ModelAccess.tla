---- MODULE ModelAccess ----
\* How hosted agents reach models: our gateway (default, Jev on) or the business's own key.
\* The judge runs only with a person's consent.
VARIABLES st, consent
vars == <<st, consent>>
Init == st = "unset" /\ consent = FALSE
PersonPicksGateway == st = "unset" /\ st' = "gateway" /\ UNCHANGED consent
PersonAddsOwnKey == st \in {"unset", "gateway"} /\ st' = "ownKey" /\ UNCHANGED consent
PersonGivesJudgeConsent == ~consent /\ st # "unset" /\ consent' = TRUE /\ UNCHANGED st
CallsFail == st \in {"gateway", "ownKey"} /\ st' = "failing" /\ UNCHANGED consent
Recovers == st = "failing" /\ st' = "gateway" /\ UNCHANGED consent
PersonRevokes == st \in {"ownKey", "failing"} /\ st' = "unset" /\ consent' = FALSE
Next == PersonPicksGateway \/ PersonAddsOwnKey \/ PersonGivesJudgeConsent \/ CallsFail \/ Recovers \/ PersonRevokes
Spec == Init /\ [][Next]_vars
NoConsentWithoutAccess == st = "unset" => ~consent
====
