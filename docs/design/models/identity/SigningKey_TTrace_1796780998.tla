---- MODULE SigningKey_TTrace_1796780998 ----
EXTENDS Sequences, TLCExt, Toolbox, SigningKey_TEConstants, SigningKey, Naturals, TLC

_expression ==
    LET SigningKey_TEExpression == INSTANCE SigningKey_TEExpression
    IN SigningKey_TEExpression!expression
----

_trace ==
    LET SigningKey_TETrace == INSTANCE SigningKey_TETrace
    IN SigningKey_TETrace!trace
----

_inv ==
    ~(
        TLCGet("level") = Len(_TETrace)
        /\
        pc = ((p1 :> "idle" @@ p2 :> "idle"))
        /\
        due = ({k1})
        /\
        by = ((k1 :> "bootstrap" @@ k2 :> k1 @@ k3 :> NoKey))
        /\
        holder = ((k1 :> p1 @@ k2 :> p1 @@ k3 :> NoKey))
        /\
        acts = ({})
        /\
        seen = ((p1 :> {k1, k2} @@ p2 :> {}))
        /\
        target = ((p1 :> NoKey @@ p2 :> NoKey))
        /\
        status = ((k1 :> "expired" @@ k2 :> "revoked" @@ k3 :> "absent"))
    )
----

_init ==
    /\ acts = _TETrace[1].acts
    /\ holder = _TETrace[1].holder
    /\ seen = _TETrace[1].seen
    /\ target = _TETrace[1].target
    /\ by = _TETrace[1].by
    /\ status = _TETrace[1].status
    /\ due = _TETrace[1].due
    /\ pc = _TETrace[1].pc
----

_next ==
    /\ \E i,j \in DOMAIN _TETrace:
        /\ \/ /\ j = i + 1
              /\ i = TLCGet("level")
        /\ acts  = _TETrace[i].acts
        /\ acts' = _TETrace[j].acts
        /\ holder  = _TETrace[i].holder
        /\ holder' = _TETrace[j].holder
        /\ seen  = _TETrace[i].seen
        /\ seen' = _TETrace[j].seen
        /\ target  = _TETrace[i].target
        /\ target' = _TETrace[j].target
        /\ by  = _TETrace[i].by
        /\ by' = _TETrace[j].by
        /\ status  = _TETrace[i].status
        /\ status' = _TETrace[j].status
        /\ due  = _TETrace[i].due
        /\ due' = _TETrace[j].due
        /\ pc  = _TETrace[i].pc
        /\ pc' = _TETrace[j].pc

\* Uncomment the ASSUME below to write the states of the error trace
\* to the given file in Json format. Note that you can pass any tuple
\* to `JsonSerialize`. For example, a sub-sequence of _TETrace.
    \* ASSUME
    \*     LET J == INSTANCE Json
    \*         IN J!JsonSerialize("SigningKey_TTrace_1796780998.json", _TETrace)

=============================================================================

 Note that you can extract this module `SigningKey_TEExpression`
  to a dedicated file to reuse `expression` (the module in the 
  dedicated `SigningKey_TEExpression.tla` file takes precedence 
  over the module `SigningKey_TEExpression` below).

---- MODULE SigningKey_TEExpression ----
EXTENDS Sequences, TLCExt, Toolbox, SigningKey_TEConstants, SigningKey, Naturals, TLC

expression == 
    [
        \* To hide variables of the `SigningKey` spec from the error trace,
        \* remove the variables below.  The trace will be written in the order
        \* of the fields of this record.
        acts |-> acts
        ,holder |-> holder
        ,seen |-> seen
        ,target |-> target
        ,by |-> by
        ,status |-> status
        ,due |-> due
        ,pc |-> pc
        
        \* Put additional constant-, state-, and action-level expressions here:
        \* ,_stateNumber |-> _TEPosition
        \* ,_actsUnchanged |-> acts = acts'
        
        \* Format the `acts` variable as Json value.
        \* ,_actsJson |->
        \*     LET J == INSTANCE Json
        \*     IN J!ToJson(acts)
        
        \* Lastly, you may build expressions over arbitrary sets of states by
        \* leveraging the _TETrace operator.  For example, this is how to
        \* count the number of times a spec variable changed up to the current
        \* state in the trace.
        \* ,_actsModCount |->
        \*     LET F[s \in DOMAIN _TETrace] ==
        \*         IF s = 1 THEN 0
        \*         ELSE IF _TETrace[s].acts # _TETrace[s-1].acts
        \*             THEN 1 + F[s-1] ELSE F[s-1]
        \*     IN F[_TEPosition - 1]
    ]

=============================================================================



Parsing and semantic processing can take forever if the trace below is long.
 In this case, it is advised to uncomment the module below to deserialize the
 trace from a generated binary file.

\*
\*---- MODULE SigningKey_TETrace ----
\*EXTENDS IOUtils, SigningKey_TEConstants, SigningKey, TLC
\*
\*trace == IODeserialize("SigningKey_TTrace_1796780998.bin", TRUE)
\*
\*=============================================================================
\*

---- MODULE SigningKey_TETrace ----
EXTENDS SigningKey_TEConstants, SigningKey, TLC

trace == 
    <<
    ([pc |-> (p1 :> "idle" @@ p2 :> "idle"),due |-> {},by |-> (k1 :> NoKey @@ k2 :> NoKey @@ k3 :> NoKey),holder |-> (k1 :> NoKey @@ k2 :> NoKey @@ k3 :> NoKey),acts |-> {},seen |-> (p1 :> {} @@ p2 :> {}),target |-> (p1 :> NoKey @@ p2 :> NoKey),status |-> (k1 :> "absent" @@ k2 :> "absent" @@ k3 :> "absent")]),
    ([pc |-> (p1 :> "idle" @@ p2 :> "idle"),due |-> {},by |-> (k1 :> NoKey @@ k2 :> NoKey @@ k3 :> NoKey),holder |-> (k1 :> p1 @@ k2 :> NoKey @@ k3 :> NoKey),acts |-> {},seen |-> (p1 :> {} @@ p2 :> {}),target |-> (p1 :> NoKey @@ p2 :> NoKey),status |-> (k1 :> "proposed" @@ k2 :> "absent" @@ k3 :> "absent")]),
    ([pc |-> (p1 :> "idle" @@ p2 :> "idle"),due |-> {},by |-> (k1 :> NoKey @@ k2 :> NoKey @@ k3 :> NoKey),holder |-> (k1 :> p1 @@ k2 :> p1 @@ k3 :> NoKey),acts |-> {},seen |-> (p1 :> {} @@ p2 :> {}),target |-> (p1 :> NoKey @@ p2 :> NoKey),status |-> (k1 :> "proposed" @@ k2 :> "proposed" @@ k3 :> "absent")]),
    ([pc |-> (p1 :> "idle" @@ p2 :> "idle"),due |-> {k1},by |-> (k1 :> NoKey @@ k2 :> NoKey @@ k3 :> NoKey),holder |-> (k1 :> p1 @@ k2 :> p1 @@ k3 :> NoKey),acts |-> {},seen |-> (p1 :> {} @@ p2 :> {}),target |-> (p1 :> NoKey @@ p2 :> NoKey),status |-> (k1 :> "proposed" @@ k2 :> "proposed" @@ k3 :> "absent")]),
    ([pc |-> (p1 :> "bootstrapping" @@ p2 :> "idle"),due |-> {k1},by |-> (k1 :> NoKey @@ k2 :> NoKey @@ k3 :> NoKey),holder |-> (k1 :> p1 @@ k2 :> p1 @@ k3 :> NoKey),acts |-> {},seen |-> (p1 :> {} @@ p2 :> {}),target |-> (p1 :> NoKey @@ p2 :> NoKey),status |-> (k1 :> "proposed" @@ k2 :> "proposed" @@ k3 :> "absent")]),
    ([pc |-> (p1 :> "idle" @@ p2 :> "idle"),due |-> {k1},by |-> (k1 :> "bootstrap" @@ k2 :> NoKey @@ k3 :> NoKey),holder |-> (k1 :> p1 @@ k2 :> p1 @@ k3 :> NoKey),acts |-> {},seen |-> (p1 :> {} @@ p2 :> {}),target |-> (p1 :> NoKey @@ p2 :> NoKey),status |-> (k1 :> "active" @@ k2 :> "proposed" @@ k3 :> "absent")]),
    ([pc |-> (p1 :> "idle" @@ p2 :> "idle"),due |-> {k1},by |-> (k1 :> "bootstrap" @@ k2 :> k1 @@ k3 :> NoKey),holder |-> (k1 :> p1 @@ k2 :> p1 @@ k3 :> NoKey),acts |-> {},seen |-> (p1 :> {} @@ p2 :> {}),target |-> (p1 :> NoKey @@ p2 :> NoKey),status |-> (k1 :> "active" @@ k2 :> "active" @@ k3 :> "absent")]),
    ([pc |-> (p1 :> "revoking" @@ p2 :> "idle"),due |-> {k1},by |-> (k1 :> "bootstrap" @@ k2 :> k1 @@ k3 :> NoKey),holder |-> (k1 :> p1 @@ k2 :> p1 @@ k3 :> NoKey),acts |-> {},seen |-> (p1 :> {k1, k2} @@ p2 :> {}),target |-> (p1 :> k2 @@ p2 :> NoKey),status |-> (k1 :> "active" @@ k2 :> "active" @@ k3 :> "absent")]),
    ([pc |-> (p1 :> "revoking" @@ p2 :> "idle"),due |-> {k1},by |-> (k1 :> "bootstrap" @@ k2 :> k1 @@ k3 :> NoKey),holder |-> (k1 :> p1 @@ k2 :> p1 @@ k3 :> NoKey),acts |-> {},seen |-> (p1 :> {k1, k2} @@ p2 :> {}),target |-> (p1 :> k2 @@ p2 :> NoKey),status |-> (k1 :> "expired" @@ k2 :> "active" @@ k3 :> "absent")]),
    ([pc |-> (p1 :> "idle" @@ p2 :> "idle"),due |-> {k1},by |-> (k1 :> "bootstrap" @@ k2 :> k1 @@ k3 :> NoKey),holder |-> (k1 :> p1 @@ k2 :> p1 @@ k3 :> NoKey),acts |-> {},seen |-> (p1 :> {k1, k2} @@ p2 :> {}),target |-> (p1 :> NoKey @@ p2 :> NoKey),status |-> (k1 :> "expired" @@ k2 :> "revoked" @@ k3 :> "absent")])
    >>
----


=============================================================================

---- MODULE SigningKey_TEConstants ----
EXTENDS SigningKey

CONSTANTS p1, p2, w1, k1, k2, k3

=============================================================================

---- CONFIG SigningKey_TTrace_1796780998 ----
CONSTANTS
    People = { p1 , p2 }
    Workers = { w1 }
    Root = p1
    Keys = { k1 , k2 , k3 }
    RootOnly = TRUE
    KeepLast = TRUE
    Lock = FALSE
    ExpiryKeepsLast = TRUE
    NoKey = NoKey
    p1 = p1
    k2 = k2
    p2 = p2
    k3 = k3
    w1 = w1
    NoKey = NoKey
    k1 = k1

INVARIANT
    _inv

CHECK_DEADLOCK
    \* CHECK_DEADLOCK off because of PROPERTY or INVARIANT above.
    FALSE

INIT
    _init

NEXT
    _next

CONSTANT
    _TETrace <- _trace

ALIAS
    _expression
=============================================================================
\* Generated on Wed Dec 09 01:50:00 UTC 2026