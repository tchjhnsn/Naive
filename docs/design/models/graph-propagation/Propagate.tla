---------------------------- MODULE Propagate ----------------------------
\* Propagation over the venture graph's edges (EE-300 section 6), on a graph with cycles.
\* Every edge reads one way: the dependent depends on `on`, and harm flows from `on` to the dependent. A node
\* carries the roots whose own state started the harm that reaches it, and a level capped by what feeds it plus
\* the slack. The code recomputes every node each round from the round before; this model lets any one node be
\* recomputed at any time, which is the widest order the code could ever be written in.
\*
\* Three questions. Does a chaotic order reach the same answer as the synchronous one (order free)? Does it stop
\* on a graph with cycles (terminates)? Does it ever claim harm or a cap the graph does not carry (sound)?
EXTENDS Naturals, FiniteSets

CONSTANT Shape   \* 0 a cycle through every node, 1 a diamond, 2 a two-cycle feeding a third, 3 a chain

VARIABLES causes, level
vars == <<causes, level>>

Nodes == {"a", "b", "c"}

\* The nodes each node depends on. Harm flows from those into it.
Deps == CASE Shape = 0 -> [a |-> {"c"}, b |-> {"a"}, c |-> {"b"}]
          [] Shape = 1 -> [a |-> {}, b |-> {"a"}, c |-> {"a", "b"}]
          [] Shape = 2 -> [a |-> {"b"}, b |-> {"a"}, c |-> {"b"}]
          [] Shape = 3 -> [a |-> {}, b |-> {"a"}, c |-> {"b"}]
\* The nodes whose own state is down: absent, gone or impaired by their own events. Such a node is a root of the
\* harm it hands on, and it hands on the roots that reached it as well, which is `rootsOf` in propagate.ts.
Down == CASE Shape = 0 -> {"a", "c"}
          [] Shape = 1 -> {"a"}
          [] Shape = 2 -> {"b"}
          [] Shape = 3 -> {"a"}
\* Each node's own capability level, before what feeds it caps it. They are chosen so that more than one node
\* can move at the start, because a graph where only one node is ever enabled tests no order at all.
OwnLevel == CASE Shape = 0 -> [a |-> 3, b |-> 2, c |-> 4]
              [] Shape = 1 -> [a |-> 1, b |-> 5, c |-> 5]
              [] Shape = 2 -> [a |-> 4, b |-> 2, c |-> 5]
              \* A chain, so a cap and a root must travel two hops to be right.
              [] Shape = 3 -> [a |-> 0, b |-> 5, c |-> 5]
Slack == 1

Min(S) == CHOOSE x \in S : \A y \in S : x =< y

\* One node recomputed from a reading of every node: the roots that reach it, and its level capped by what feeds it.
CausesOf(n, c) == (IF n \in Down THEN {n} ELSE {}) \cup UNION {c[u] : u \in Deps[n]}
Cap(n, l) == Min({OwnLevel[n]} \cup {l[u] + Slack : u \in Deps[n]})

Init == /\ causes = [n \in Nodes |-> IF n \in Down THEN {n} ELSE {}]
        /\ level = [n \in Nodes |-> OwnLevel[n]]

\* Any one node, recomputed. No round, no order: the code's synchronous round is one run of these.
Step(n) == /\ \/ causes[n] # CausesOf(n, causes)
              \/ level[n] # Cap(n, level)
           /\ causes' = [causes EXCEPT ![n] = CausesOf(n, causes)]
           /\ level' = [level EXCEPT ![n] = Cap(n, level)]

Next == \E n \in Nodes : Step(n)
Spec == Init /\ [][Next]_vars /\ WF_vars(Next)

\* The answer, by synchronous rounds from the start. One round per node is enough for the roots to reach
\* everything, and for the level, because the longest path without a repeat is that long.
Rounds == Cardinality(Nodes) + 1
SyncC[k \in 0..Rounds] ==
  IF k = 0 THEN [n \in Nodes |-> IF n \in Down THEN {n} ELSE {}]
           ELSE [n \in Nodes |-> CausesOf(n, SyncC[k - 1])]
SyncL[k \in 0..Rounds] ==
  IF k = 0 THEN [n \in Nodes |-> OwnLevel[n]]
           ELSE [n \in Nodes |-> Cap(n, SyncL[k - 1])]
Answer == [c |-> SyncC[Rounds], l |-> SyncL[Rounds]]

\* Rules
\* Sound: a node never carries a root the graph does not bring it, and never a level under the answer.
Sound == \A n \in Nodes : causes[n] \subseteq Answer.c[n] /\ level[n] >= Answer.l[n]
\* Settled: once no node can move, the chaotic order has the synchronous answer, whatever order it ran in.
Settled == (\A n \in Nodes : causes[n] = CausesOf(n, causes) /\ level[n] = Cap(n, level))
             => (\A n \in Nodes : causes[n] = Answer.c[n] /\ level[n] = Answer.l[n])
\* Monotone: causes only grow and levels only fall, which is why a finite lattice stops it.
Monotone == [][\A n \in Nodes : causes[n] \subseteq causes'[n] /\ level'[n] =< level[n]]_vars
\* Terminates: it reaches the answer and stays there. A cycle in the graph does not stop it.
Terminates == <>[](\A n \in Nodes : causes[n] = Answer.c[n] /\ level[n] = Answer.l[n])
=============================================================================
