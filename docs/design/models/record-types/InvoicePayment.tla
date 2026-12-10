---- MODULE InvoicePayment ----
\* An invoice (commitment shape) and the payments against it (request shape, executed by the system).
\* Amounts in whole units; Total is the invoice amount.
EXTENDS Naturals, FiniteSets
CONSTANTS Total, Pays
VARIABLES inv, paid, pay
vars == <<inv, paid, pay>>
PayStates == {"draft", "submitted", "approved", "executed", "rejected", "cancelled"}
Amount(p) == 1
Init == inv = "draft" /\ paid = 0 /\ pay = [p \in Pays |-> "draft"]
Issue == inv = "draft" /\ inv' = "issued" /\ UNCHANGED <<paid, pay>>
\* A person voids an issued invoice only while no payment against it has been executed or approved.
Void == inv \in {"draft", "issued", "disputed"} /\ paid = 0
        /\ \A p \in Pays : pay[p] \notin {"approved", "executed"}
        /\ inv' = "void" /\ UNCHANGED <<paid, pay>>
Dispute == inv = "issued" /\ inv' = "disputed" /\ UNCHANGED <<paid, pay>>
Submit(p) == pay[p] = "draft" /\ inv \in {"issued", "disputed"} /\ pay' = [pay EXCEPT ![p] = "submitted"] /\ UNCHANGED <<inv, paid>>
\* A person approves a payment only up to what is still owed, counting payments already approved.
Owed == Total - paid - Cardinality({q \in Pays : pay[q] = "approved"})
Approve(p) == pay[p] = "submitted" /\ inv = "issued" /\ Owed >= Amount(p)
              /\ pay' = [pay EXCEPT ![p] = "approved"] /\ UNCHANGED <<inv, paid>>
Reject(p) == pay[p] = "submitted" /\ pay' = [pay EXCEPT ![p] = "rejected"] /\ UNCHANGED <<inv, paid>>
\* The bank feed reports the payment executed; the invoice settles when nothing is owed.
Execute(p) == pay[p] = "approved" /\ pay' = [pay EXCEPT ![p] = "executed"]
              /\ paid' = paid + Amount(p)
              /\ inv' = IF paid + Amount(p) = Total THEN "settled" ELSE inv
Cancel(p) == pay[p] \in {"draft", "submitted"} /\ pay' = [pay EXCEPT ![p] = "cancelled"] /\ UNCHANGED <<inv, paid>>
Done == UNCHANGED vars
Next == Issue \/ Void \/ Dispute \/ Done \/ \E p \in Pays : Submit(p) \/ Approve(p) \/ Reject(p) \/ Execute(p) \/ Cancel(p)
Spec == Init /\ [][Next]_vars
NeverOverpaid == paid <= Total
SettledMeansPaid == inv = "settled" => paid = Total
VoidMeansNothingPaid == inv = "void" => paid = 0
NoPaymentOnDraft == inv = "draft" => \A p \in Pays : pay[p] \notin {"submitted", "approved", "executed"}
====
