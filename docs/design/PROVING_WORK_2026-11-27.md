# Proving work was done, not taking an agent's word for it

Date: 2026-11-27. Decision: EE-227. Status: built (`packages/naive/src/engine/run-proof.ts`, `workflow-run.ts`, `phase-proof.ts`, `packages/naive/src/checks/check-runs.ts`).

## The ask

Torian, 2026-11-27: "We don't want to take agents at their word for having completed a step. We want to be able to verify and for them to be able to prove that their work was completed." And: "we need to be able to verify and prove that someone has exited discovery and is in validation or in some other phase. We do that by being able to prove that the certain prerequisite records and information exist." And: agents that check other agents "are no longer looking for taking another agent's word that they completed the work. They're looking for that agent to deliver some sort of package that they are able to check."

## The problem

Every element of APQC's PCF has a workflow or a skill (EE-226), but before this change a run was one line in `.naive/workflow-runs.jsonl` that said `outcome: done` and, at best, listed the step ids the agent said it finished (`naive due record --steps`). Nothing tied a step to anything that happened. The skipped ledger, the element states (EE-190) and the loop all read that line as true. A phase gate counted a record as present if a file sat at its path, whoever wrote it and however.

That is self-report, and self-report fails in known ways. The failure modes this design closes, each with the rule that closes it:

| Failure | What it looks like | The rule |
|---|---|---|
| Claimed, not done | "Step 3 done" with nothing written | A done step needs evidence: provenance lines it wrote. None is unproven |
| Stale evidence | Pointing at a record written last month | Each line must fall inside the step's time window |
| Borrowed evidence | Pointing at another agent's or another run's write | Each line must carry the step's own session and the runner's role (or a specialist of its function) |
| Edited after | A record changed by hand after its recorded write | A record counts only when its bytes match its last recorded write; the blob store must hold those bytes |
| Wrong output | Writing somewhere the step does not touch | Each line's route must be one the step may write (its `writes`, else its function's reach) |
| Off the books | Writing a file directly, outside the router | Each line must name a route, that is, it went through the router, the gate and provenance |
| Silent skip | Leaving a step out of the report | A step with no result is missing, and the run does not verify |
| Convenient "not needed" | Calling a required step optional | Only a step with `consider` may be judged not needed, and only with a reason |
| Nothing to show | A decision step with nothing to decide | Allowed only for a step whose writes are all `decisions/*`, with a reason, and reported as reasoned, never proven |
| Crash mid-run | Steps run twice or lost | Each step is a durable Effect activity: a finished step is not run again after a crash |
| Hand-made phase exit | Gate records written by hand, or a run that lied | The phase's gate records must be proven, its latest runs must verify, and its intakes must be walked |

## What other systems do

- **Task and project tools** (issue trackers, checklists, stage-gate reviews): a person or an agent ticks a box. The tick is the claim, and a reviewer reads the deliverable if they read anything. Nothing binds the tick to the work.
- **CI and job schedulers**: a step succeeds when its process exits 0. That proves the process ended, not that it produced what it should; a script can exit 0 having done nothing.
- **Durable execution engines** (Effect's workflow module among them, which Naive uses): the engine records that an activity completed and replays it after a crash. That makes a run resumable and exactly-once at the activity level. It still records what the activity returned, so an activity that returns "done" is believed.
- **Agent frameworks**: an agent's final message that the task is complete ends the task. Evaluations of coding agents moved to running the tests themselves because the agent's own report was not reliable.
- **Supply chain attestation** (in-toto, SLSA provenance): each step of a build records the hashes of what it consumed and produced, and a verifier checks the chain of those records against a layout of who may perform each step. This is the closest prior art: evidence is hashes of artifacts, bound to who produced them, checked by someone else.
- **Financial audit** (ISA 500, Audit Evidence): an auditor does not accept management's statement that a control ran; they inspect evidence that it ran, and judge whether it is sufficient and appropriate.

Naive takes the attestation and audit stance and applies it to business work: the evidence is the venture's own hash-chained provenance log and blob store, which every router write already feeds, and the verifier is code anyone can run.

## The design

```mermaid
flowchart TD
  runner["naive workflow run (workflow-run.ts)"] -->|"one Effect activity per step"| step["step: agent harness with MENTURA_SESSION=run:R/S"]
  step -->|"writes through the router"| router["router: gate, reach, prerequisites"]
  router --> prov["provenance.jsonl (hash chain)"]
  router --> blobs[".naive/blobs (bytes by sha256)"]
  step -->|"status and why only"| result["NAIVE_STEP_RESULT"]
  runner -->|"gathers lines by session, times the window"| pkg["run package: one result per step"]
  pkg --> log[".naive/workflow-runs.jsonl"]
  log --> verify["run-proof.ts verifyRun"]
  prov --> verify
  blobs --> verify
  verify --> skipped["skipped ledger: unproven steps stay"]
  verify --> checkruns["check-runs.ts, naive check"]
  verify --> phase["phase-proof.ts"]
  prov --> phase
  phase --> life["lifecycle: naive phase refuses without proof"]
  verify --> lead["leads and requesters verify packages, not words"]
```

- **The run package.** A run line gains `run`, `started`, `observed` and `results`: one result per step, `done`, `not-needed`, `nothing-to-record` or `skipped`, with a reason where it is not done. A done result carries the hashes of the provenance lines the step wrote, gathered from the log by the step's session `run:<run id>/<step id>`. The agent never lists its own evidence.
- **The verifier.** `verifyRun` in `run-proof.ts` is pure. For each evidence line it checks: the line is in the log, the chain holds up to it, the session is the step's, the role is the runner's or a specialist of its function, the time is in the step's window, it went through the router to a route the step may write, it put work down (a write, a draft, an accept, a merge, a rollback or a confirm), and the blob store holds its bytes. A held draft is evidence of work, marked held, since the person has not accepted it yet. Each step's verdict is proven, considered, reasoned, unproven, skipped, missing or not allowed, and a run verifies when every step is proven, considered or reasoned. `naive runs` lists every run and `naive runs verify <run>` checks one.
- **The observed runner.** `naive workflow run <function>/<workflow>` runs each step as one activity of an Effect workflow (`effect/workflow`): it sets the session, starts the agent harness (`NAIVE_AGENT_CMD`) on that one step, times the window itself and reads the evidence from the log when the harness returns. With `durable.engine` sqlite or postgres a killed run resumes without running finished steps again. A run recorded by hand (`naive due record --run --started --results`) is reported, not observed: its evidence is still gathered from the log by session, but its window is the one it states.
- **What reads it.** The skipped ledger leaves every step a run's proof does not accept on the ledger, so a claimed step that is not borne out is still owed. `check-runs.ts` fails when a workflow's latest run does not verify, and `naive check` runs it. The function agent's prompt and the lead skill say to check another agent's package with `naive runs verify`, never its say-so.
- **Phase exit.** `phase-proof.ts` is added to the lifecycle gate's blocking list, always. A venture leaves a phase only when each record type the phase's gate names, and its exit criteria, has a file whose bytes match its last recorded write (proven, or adopted by a person's baseline); when the latest finished run of each workflow the phase lists verifies; and when each intake the phase lists has a verified run or a meeting closed with its goal reached. A person may still pass `--override` with a reason, which the phase change keeps.

## Runtime view

How one run goes, from `naive workflow run <function>/<workflow>` to the run log and `naive runs verify <run>`.
Everything here runs on the laptop: the runner is one Node process, each step it hands an agent is one child process of the harness in `NAIVE_AGENT_CMD`, and every write goes through the router into the venture's `provenance.jsonl` and `.naive/blobs/`. The run log is `.naive/workflow-runs.jsonl`, written by `recordRun` in `packages/naive/src/engine/due.ts` under the one timeline lock. No host runs workflows yet (not built).

### State model checked first

`docs/design/models/workflow-run/WorkflowRun.tla` models the runner and the verifier for one workflow and one subject. A process opens the run (`openRunEffect` in `packages/naive/src/core/effect/durable.ts` keeps the run id in `.naive/durable-runs/` until the run is recorded). For each step it notes the step's start, starts an honest agent that writes one provenance line under the step's session `run:<run>/<step>`, notes the end, gathers every line under that session as the step's evidence (`evidenceFor`) and judges it by `verifyStep`'s window rule: proven when there is evidence and every line sits inside the step's start and end. The result is then stored as a durable activity, so a resumed run answers it from storage. A process may die after its agent started and before the step's result is stored, which is where `crashSeam` kills it in the tests. TLC checked two rules: an honest agent that wrote every step's record under its session gets a run that verifies (`HonestRunVerifies`), and a stored step never runs again (`NoRerunOfStored`). The model allows the agent to run again when the process dies between the agent's write and the stored result. The runner closes that gap with evidence first: a step whose result file the agent already wrote under this run is settled from it on resume without starting the agent, and a step with lines under its session and no result file starts the agent again with those lines named in its task.

On the code as it was (`WorkflowRun.cfg`, one process, a durable engine, one crash) TLC broke `HonestRunVerifies`. Its shortest path (13 states):

1. The process opens run 1 and begins step 1 at time 1.
2. The agent writes the step's record at time 2, under the session `run:1/1`.
3. The process dies before the step's result is stored.
4. It is started again. `openRun` returns run 1, so the step runs again under the same session, and it begins at time 3, because the start was read from the clock inside the step's activity, which runs again.
5. The agent writes the record again at time 4. The runner gathers both lines, since both are under the session.
6. The line from time 2 is before the step's new start, so the step is unproven, and the run is recorded unverified though the agent did every step.

`packages/naive/src/engine/run-proof-test.ts` replays it on the real runner with a sqlite engine and a stand-in harness: killed with `NAIVE_DURABLE_KILL=step/read-what-exists:<marker>`, the resumed run wrote two drafts and reported `read-what-exists` unproven, "written ... before the step started".

The fix: the runner stores each step's start as an activity of its own, `began/<step>`, before the step's activity (`runWorkflow` in `packages/naive/src/engine/workflow-run.ts`), and `runStep` uses that start. A step run again after a crash keeps its first start, so the first attempt's line is inside its window and both attempts' lines count. With it TLC finds no broken rule (`WorkflowRunFixed.cfg`, 41 distinct states), and the test passes. A step whose result was stored is answered from storage and never runs again in either config.

`Concurrent.cfg` checks two processes that start the same workflow and subject at once, as a person's `naive workflow run` and a `naive loop tick` can, on the memory engine. TLC breaks `HonestRunVerifies` in 9 states: the first process opens run 1 and its agent writes at time 2; the second process starts, `openRun` reads the same file and returns run 1, and its step begins at time 3; it gathers the first process's line, which is before its own start, so its step is unproven and it records run 1 unverified. Both processes record a line for run 1, so two processes share one run. The window half of that path no longer holds, because a step's start is kept beside the open run (`stepBegan` in `packages/naive/src/core/effect/durable.ts`), so the second process reads the first one's start and the line sits inside the step's window. `Concurrent.cfg` now checks only `OneProcessPerRun` with the claim off (`Claim = FALSE`), and TLC breaks it in 11 states (134 distinct): process 1 opens run 1 (2), its step begins (3), its agent writes (4) and its result is stored (5); process 2 opens, `openRun` reads the same file and returns run 1 (6); process 1 records run 1 (7); process 2's step begins (8), its agent writes (9), its result is stored (10) and it records run 1 too (11).

The fix is a claim per run (`Claim = TRUE`): a process takes the run's claim before it opens the run and holds it until it records the run, a process that finds it held is refused and opens nothing, and a process that dies lets it go. With it TLC finds no broken rule on `ConcurrentClaimed.cfg` (the same two processes on the memory engine, 31 distinct states, `HonestRunVerifies`, `NoRerunOfStored` and `OneProcessPerRun`) nor on `ConcurrentClaimedCrash.cfg` (two steps, a durable engine and one crash, where the second process takes the dead one's claim and resumes its run, 409 distinct states). In the code the claim is `claimRun` in `packages/naive/src/core/effect/durable.ts`, the lock file `.naive/durable-runs/workflows-<key>.lock` taken through `lockFile` with no wait, inside the effect `runDurable` runs and before `openRunEffect`, and let go when the runner is done with the run: recorded, waiting on a person, or failed. A second `naive workflow run` of one workflow and subject is refused at once with exit 5, and a loop tick whose start meets that exit records no run and reports `started-elsewhere` (`node packages/naive/src/engine/workflow-wait-test.ts` races two processes, `node packages/naive/src/engine/loop-test.ts` the loop's side).

### 1. A run with a judge step and a generate step

Trigger: a person or the loop runs `naive workflow run <function>/<workflow>` for a workflow whose steps include a judge step (for example `feed-decisions`) and the step after it named `<id>-write`.

Steps:

1. The runner checks the workflow exists, the subject if the workflow takes one, and the prerequisites (`prerequisitesOf`); a blocked workflow or no `NAIVE_AGENT_CMD` is refused and exits 3.
2. It opens the run, stores the run's start, and for each step stores `began/<step>` and then runs `step/<step>`.
3. The judge step goes through the judge seam (`judgeStep` in `packages/naive/src/engine/step-judge.ts`). Its answer line goes into `.naive/judge-answers.jsonl`, and the step's result is `nothing-to-record` with `judged` naming that line. The call is handed to `<id>-write`.
4. The generate step `<id>-write` is handed to the agent with the judge's call in its task. The agent writes through the router under `run:<run>/<id>-write`; each write is a provenance line, or a held draft when the gate holds it. The agent writes only its status to `NAIVE_STEP_RESULT`, and the runner gathers the lines itself.
5. The runner records the run with one result per step through `recordRun`, and checks it with `verifyRunById`.

Records: provenance lines with their blobs, the judge answer line, the run line. Authority: the agent writes as the function agent, inside its reach and under the gate; only the runner names evidence; only a person accepts a held draft. Failure path: with no judge, no consent or a failed judge, the judge step goes to the agent and its result says why. Ends: the run line is written and the open run is closed.

### 2. A step left unproven

Trigger: a step's agent says done but wrote nothing under its session, wrote under another session, or wrote to a route the step may not write.

Steps: the runner gathers no line (or only lines that fail a check) for the step; `verifyStep` gives it unproven with each problem; the run is recorded `done` but verifies as unverified; `naive runs verify <run>` exits 1 and names the step; the skipped ledger keeps the step as owed; `check-runs.ts` fails while this is the workflow's latest finished run.

Authority: the agent cannot make a step proven by its word. A person's step (engine person) is never handed to an agent: it is skipped for a person and stays on the ledger. Ends: a later run of the workflow whose steps are proven, or a person doing the step.

Added since (EE-227, `packages/naive/src/engine/workflow-wait.ts`): `naive workflow run --wait` makes the run wait for the person instead of stepping over them, on one decision and one `DurableDeferred` per run and step, and `naive workflow resume <run>` carries it on from their answer. A person's own provenance line counts as the evidence of their own step (`ownStep` in `run-proof.ts`), so a person who writes their records under the step's session proves it, and a step they answered `done` with nothing written is still unproven and stays on the ledger. Waiting is opt-in, because a waiting run records no run line and the workflow stays due. The states, the two rules and the crash points are modelled in `docs/design/models/workflow-run/WorkflowWait.tla` and set out in `packages/naive/src/engine/README.md`.

### 3. A run killed and resumed

Trigger: the runner's process dies mid-run with `durable.engine` sqlite or postgres in `naive.config.json`.

Steps:

1. Steps whose results were stored before the crash are answered from storage on the next start and are not run again.
2. The step that was running has its start already stored as `began/<step>`, so it runs again with that start and under the same session.
3. If its agent wrote before the crash, those lines are gathered with the second attempt's lines and both count as evidence. The record may be written twice (in the test, two drafts); the router keeps both lines.
4. The run is recorded once and the open run in `.naive/durable-runs/` is closed.

Failure path: with the memory engine (the default) no step result survives the process, but `openRunEffect` still returns the same run id, because the run is closed only when it succeeds. The next start reruns every step under the same `run:<run>/<step>` sessions with new starts, so the lines the first attempt wrote fall before the new windows and those steps are unproven. TLC shows it on `WorkflowRunFixed.cfg` with `Durable` set to false (13 states). This is not fixed here. Ends: the run line is written.

```mermaid
sequenceDiagram
  autonumber
  participant R as naive workflow run (workflow-run.ts)
  participant D as durable store (.naive/durable-workflows.sqlite)
  participant A as agent harness (NAIVE_AGENT_CMD)
  participant G as router and gate
  participant P as provenance.jsonl and .naive/blobs
  participant L as .naive/workflow-runs.jsonl
  R->>D: openRun, started
  loop each step
    R->>D: began/step (answered from storage on resume)
    alt stored step/step
      D-->>R: the stored result, the step is not run
    else judge step
      R->>R: judge seam, answer line, hand the call on
    else person step
      R-->>R: skipped for a person, or with --wait the run waits on their decision
    else generate or code step
      R->>A: one step, session run:R/step
      A->>G: writes as the function agent
      G->>P: provenance line and bytes, or a held draft
      A-->>R: status in NAIVE_STEP_RESULT
      R->>P: gather lines under the session
      R->>D: step/step result
    end
  end
  R->>L: recordRun under the timeline lock
  R->>R: verifyRunById
```

### What the model does not cover

- A run's own state is now a node kind (`packages/naive/src/engine/kinds/workflow-run.ts`, EE-300): running, waiting, finished, failed or abandoned, folded from the run line and `verifyRun`'s verdicts. A run waiting under `--wait` records no run line, so the kind does not see it (not built); it reaches waiting only from a person's step the runner skipped for a person.
- The `began/<step>` fix helped only the durable engines (sqlite, postgres). On the memory engine a crashed run was reopened under the same id with every step rerun, and its earlier lines left those steps unproven (flow 3 above). Since EE-227's waiting work the start is no longer an activity at all: `stepBegan` in `packages/naive/src/core/effect/durable.ts` keeps each step's first start beside the open run, which every engine reads, so a step rerun in a new process keeps the window its first attempt wrote in. Rerunning every step on the memory engine is still how a crashed run is picked up; what is fixed is that the rerun no longer loses the first attempt's evidence.
- Two runs of one workflow and subject at once: the second is refused with exit 5 while the first holds the run's claim (`Concurrent.cfg` and `ConcurrentClaimed.cfg` above). The signal pull and the recipe search open durable runs of their own (kinds `signals` and `recipes`) and take the same claim through `claimedRun`: `ConcurrentDurable.cfg` is two processes on a durable engine with no claim, where TLC breaks `OneProcessPerRun` (410 distinct states), and `ConcurrentDurableClaimed.cfg` is the same with the claim, where it finds no broken rule (49 distinct states). A second `naive signals pull`, or a second `naive recipes search` of one pattern, exits 5. A run that waits on a person lets the claim go when its process exits, so a run started without `--wait` while it waits opens the same open run and settles the person's step for a person; that is not fixed.
- A judge step killed after its answer line was logged and before its result was stored asks the judge again; the model has no judge step.
- A crash inside the agent's own writes, between the record and its provenance line, is the router's concern and is not modelled here.
- The model has one honest agent per step and one crash. An agent that writes outside its session, a broken provenance chain and the review flags of `naive runs verify` are covered by `run-proof-test.ts`, not by the model.
- Duplicate writes on a resumed step are kept, not merged: no step is idempotent by design (not built).

## What this does not prove

- **That the work is good.** Proof of execution is not proof of quality. A proven step wrote the right kind of record at the right time; whether the record is right is the review criterion each workflow carries for its lead, and the evidence grade for validation records.
- **Who someone is.** A role and a session are declared through environment variables, so a process that sets another role's id can write as that role. The router's reach rules limit what any role writes, and the provenance chain catches an edit after the fact, but signed identity is not built (the code audit of 2026-11-27 names it).
- **A meeting record's own provenance.** An intake settled by a meeting is read from the meeting record as it stands, as EE-217's prerequisites read it.
- **Older runs.** A run that only names step ids proves nothing and is reported that way; it is not rewritten.

