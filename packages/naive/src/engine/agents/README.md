# agents

Up: [engine](../README.md)

## What this is

The agents that act in the box: one function agent per function and one lead agent per portfolio, with the brief each is given. They are derived from Naive's own data; the node in a business is the worker record a deployment writes.

The function agents and lead agents, derived from Naive's own data (EE-124; they moved here from everything-ecosystem `platform/agents/`). Every function in [`departments.json`](../../functions/departments.json) has its agent as a role in the role library ([`../../roles/`](../../roles/)), `<function>-agent`, and every role there with a portfolio is a lead. The agent is still derived: its charter, workflows, decision matrix, skills and write reach come from its function module and the data model, and the role record is read for the role itself, so the library and `departments.json` must agree about the 13. The library's loader, [`roles.ts`](../../roles/roles.ts), sits with the library in layer B, and the agents here read it. The specs import no agent framework, so any harness can read them; Mentura builds its deepagents from them, and any MCP client reads them through Naive's MCP server (`mentura_agent_brief`, `mentura_route_task`), so no harness plugin is needed to staff an agent.

## Where things are

| Path | Holds |
|---|---|
| [`function-spec.ts`](./function-spec.ts) | `functionAgent(id)`: the role `<id>-agent` read from the role library, which must be an agent role of that function, charter, the module's `agent.md`, purpose, intake, workflows and decision matrix, skills, and write reach (decisions, handoffs (`operations/handoff/*`, so a workflow step can pass work to another function) plus the routes of the record types the data model gives the function, never the team plan); `findFunctionAgent(id)`, the same lookup as an answer rather than a throw: null when the installed Naive has no such function, so a caller that renders what it finds asks instead of catching, while a function departments.json does list whose library role breaks one of those invariants still throws, because that is Naive's own data; `teamPlanEntry` for the entry a person adds to staff it; `functionResearcher(id)` for the function's researcher |
| [`reach.ts`](./reach.ts) | `functionWrites(id, dir)`, a function agent's write globs, less any route only the signal projector writes (`writer: "projection"`, such as `purpose/competitor-signals/[id]`, which every other actor is refused), deduplicated (EE-215: a function that owns the handoff record type listed `operations/handoff/*` twice), which `functionAgent(id).writes` uses; `functionOfAgent(role)`; and `reachRefusal`, the rule the router applies (`reachOfWrite` in [`../../router/gate-hooks.ts`](../../router/gate-hooks.ts)): a write by `<function>-agent` outside those globs is refused before the schema (rule `agent-reach`). It holds the same rule for a digital worker (EE-235), with `reachOf` from the worker kind ([`../kinds/worker.ts`](../kinds/README.md)): `workerOfAgent(role)` reads `<stem>-worker-<slug>` and a migrated `<function>-specialist-<slug>`, `roleReach(role, dir)` is a role's reach (a function agent's globs, a lead's own, a merged role's union of its parents, none for a person role), `deployerReach(by, dir)` is what a deployer may give (a lead's own plus its portfolio, a function agent's globs, nothing for a worker, no bound for a person), `within` and `narrowWrites` say which globs one list covers of another, `readWorker(dir, id)` reads the record fresh on every write, and `workerReach(record, dir, now)` gives the globs both the role and the deployer still cover and why the reach is gone (proposed, suspended, ended, expired, or nothing left), so a worker is never wider than its role or its deployer whatever the record says (rule `worker-reach`). `within` and `narrowWrites` are re-exported from [`../../platform/access.ts`](../../platform/README.md), where glob containment sits beside `routeGlob`, so the framework reads it without reaching into the agents. A business may configure a role's reach instead of taking the derivation (EE-308): `permissionWrites(role, dir)` gives the globs an active record names, with `reachOf` from the permission kind ([`../kinds/permission.ts`](../kinds/README.md)) and the record read by `readPermission` in [`../permissions.ts`](../README.md), which also owns the `it/permissions` route base; that read is an Effect (EE-125), run through the one bridge this module keeps for the reach rules that are still synchronous, so a record that is not JSON throws instead of reading as no configuration, which would hand the role the wider reach it derives; `roleReach` is that record else `derivedReach`, the derivation on its own, which is the ceiling a record is held to. The same record configures the role's decision rights (EE-309), which [`../permissions.ts`](../README.md) resolves with `rightsOf` the same way: the record's when it names them, the framework's default otherwise. It configures the role's tooling too (EE-311), which `toolingOf` resolves beside them: the connection ids an active record's `tooling.connections` names, else null, which narrows nothing. The door's decoder hands `derivedReach` to that module's `reachCheck`, because the derivation is the agents and the ceiling is the framework. A role with no active record keeps the derivation, so a business that writes none of these behaves as it did |
| [`teams.ts`](./teams.ts) | Teams (EE-276): `readTeams(dir)` and `readTeam(dir, id)` read `operations/teams/<id>.json`, and `teamErrors(teams, ctx)` is the pure rule list `check-team.ts` runs: Team Topologies' four topologies and three interaction modes, every seat and a lead role a known role, a person in `people/people.json`, a seat's worker existing with the seat's role, owned functions, record types and routes that exist with each record type and route owned by one team, and interactions between two teams that exist in one mode. Tested by `teams-test.ts` |
| [`openshell-bridge.ts`](./openshell-bridge.ts) | The agent host hook's OpenShell bridge (agent stack steps 3 and 4). `sandboxActions` reads the worker kind's table. `syncSandboxes` applies create, stop and delete once from provenance, and `sandboxOf` reads `.naive/sandboxes.jsonl`. `syncProposals` files one decision per pending rule and applies a person's allow or deny. `naive workers sandbox`, `naive workers sandbox sync --api <host:port> [--dry-run]` and `naive workers sandbox proposals [--api <host:port>]` are the commands. A created sandbox's policy names the connected connections the worker's function owns as its tools (EE-310). MCP rules are not built. Tested by [`openshell-bridge-test.ts`](./openshell-bridge-test.ts) and [`openshell-proposals-test.ts`](./openshell-proposals-test.ts) |
| [`openshell-proposals.ts`](./openshell-proposals.ts) | The pure half of a policy proposal (agent stack step 4). `proposalClass` names the decision class from the target: a payment host or payment action is `spend-money`, a send, post or publish is `public-commitment`, a signature or terms acceptance is `legal-or-terms`, and anything else is `security-loosening`, the class in `governance/decision-rights.json` for widening permissions. Where a connection's `endpoints` name the host, the class is that connection's action. Tested by [`openshell-proposals-test.ts`](./openshell-proposals-test.ts) |
| [`workers.ts`](./workers.ts) | `naive workers` (EE-235). `deployPlan` is the pure rule for a deployment: a person role is never deployed, a function agent deploys only itself, a lead or a person deploys any agent role, a worker deploys none, the sponsor is a person of the venture, a temporary worker has one task, skills are the role's, the writes are never wider than the role's reach and the deployer's, and the ttl is a duration; it starts proposed. `deploy(dir, input)` writes `operations/workers/<id>.json` through the shared record writer, and activates it at once only when a person deploys it. `deployContext` reads what `deployPlan` needs, so a caller checks a deployment before writing, and `deploy`'s `acting` option takes the acting agent from a caller that checked who acts itself, which the staffing plan does (EE-236). A worker's `plan` names the staffing decision and candidate that proposed it. `movePlan` and `move` walk the worker kind's table ([`../kinds/worker.ts`](../kinds/README.md), EE-300): only a person activates or resumes, an agent suspends or ends only a worker it deployed or itself, and expire only after the expiry. `workerWriteRefusal` renders what the door (`admit` in [`../../platform/graph/admit.ts`](../../platform/graph/admit.ts)) says about a write to the record itself (rule `worker-lifecycle`): an ended worker is never rewritten, the status moves only along that table, and the fields that never change, the ones that never widen and the one only a person moves are the kind's own `fields`, read through `fieldRules`. Loading this module registers every kind in [`../kinds/index.ts`](../kinds/index.ts) with that door through `registerKinds` (EE-305): the connection, the decision, the document rung, the gap, the permission configuration, the role, the route, the target part and the worker. `loadAuthority` also gives the door a decoder per stored kind: the worker, the target architecture, the connection (EE-310), the role and the permission configuration (EE-308), whose decoder measures the ceiling with `reachCheck` in [`../permissions.ts`](../README.md) against the business the door names in `where.dir` and that business's delegation in `where.delegation`, both read by the write path, then asks `permissionAdmission`. The decoder itself reads no file: it hands over the delegation it was given, the day, and `derivedReach` for the role. `countWorkers` and `history` back `count` and `history`. `rolePlan` and `writeRole` let a lead or a person write a temporary venture role at `governance/roles/<id>/role.json` (`status` temporary, `proposed_by`, `created_at`) or merge two or more (`merged_from`, the union of their `pcf` and `artifacts`, a reach never wider than the lead's portfolio); `proposePromotions` files `promote-role-<id>` once a temporary role has been deployed `promote_after` times, and `promote` is a person's: it accepts that decision and makes the role durable. Both `writeRole` and `promote` ask the role kind ([`../kinds/role.ts`](../kinds/README.md), EE-300), so an agent's promote is refused by the machine. The defaults are unvalidated priors in [`../workers.json`](../workers.json), overridden under `workers` in `naive.config.json`. `token <id> --by <person>` (`issueWorkerToken`) issues a worker token for the HTTP API ([`../../platform/worker-tokens.ts`](../../platform/README.md)) to an active worker and prints it once, refusing an agent; `tokens [<id>]` lists them and `revoke (<token id> | --worker <id>)` revokes them, and `move` revokes a worker's tokens when it ends. Tested in [`workers-test.ts`](../../interfaces/tests/workers-test.ts) and [`worker-tokens-test.ts`](../../interfaces/tests/worker-tokens-test.ts) || [`lead-spec.ts`](./lead-spec.ts) | `leadAgent(id)`: portfolio, measure kinds, grantable classes and reach (its lead plan, decisions and handoffs); `routeFor(task, dir)`, the routing rule ([`route-task.ts`](../route-task.ts)) with the tool that takes the task, built by `answerFor(routed, dir)`, which [`../classify-task.ts`](../classify-task.ts) shares; `routeContext` also lists `classes`, every class the venture's grants name, which the judge labels a task from (EE-257) |
| [`brief.ts`](./brief.ts) | `agentBrief(role, dir)`: what an MCP client reads to act as a role, a function agent's spec with the text of its `agent.md`, its workflows and decision matrix, or a lead's spec with its skill, plus the environment to act under (`MENTURA_ACTOR_ID`) and the team-plan entry that staffs it, every path relative to the Naive root; `agentRoles()` lists the roles. The MCP server answers `mentura_agent_brief` with it and `mentura_route_task` with `routeFor`. The brief tells the agent that a step with `consider` is optional (EE-181). It also carries `rights`, the decision rights in force over the role (EE-309, `rightsOf` in [`../permissions.ts`](../README.md)), with the source they came from: the business's permission configuration for that role when it keeps one, and the framework's default otherwise. So the `how` names the rights and not a matrix level, and an agent of a business that configured its own reads its own. It carries `tools` too (EE-311, `briefTools`): each tool the role declares in its `role.json`, or derives from its function's or its portfolio's clusters, with the business's connections of that cluster, the ones a person has connected, the ones its permission record admits (`usable`, which is all the role may reach), and `gaps`, one sentence per required tool nothing usable answers. `toolReach` and `toolGaps` in [`../role-tools.ts`](../README.md) are the rules, so the brief and `check-connections.ts` say the same thing about the same facts. With no business folder there are no connections to read, so nothing is answered, nothing is a gap and `business` is false. `toolSentence` is the one clause the `how` says about it: which tools the role may reach here, and that one it cannot reach is work to do in records or for a person to connect, never a tool reached another way. A role that declares and derives none has no entries, so its brief says nothing about tools it never asked for. Its `how` also tells a function agent to read `foundation/telos` and `foundation/goals` first and name the goal the run serves, to stop only when the workflow's `done_criteria` pass, to ask the person what only they can know and otherwise record the gap as an assumption, and to cite the record behind every claim; a lead's `how` names the measures its plan binds and that it never verifies its own work (EE-215). A digital worker's brief (EE-235) is its record with the reach the router would still give it now, its role's `agent.md` or skill as its instructions and the `SKILL.md` of each skill it was given, and a `how` naming its role, who deployed and sponsors it and its task. It has no `team_plan_entry`, because its reach is its record and not the plan, and without a venture folder it has no brief at all. Every brief carries `scope` (EE-264, `briefScope(dir)`): the scope level the agent acts at, from `scopeOf` in [`../../core/scope.ts`](../../core/scope.ts) for the folder the brief is built for, global (the workspace) for a venture at the root of its workspace, project (the venture) for any other venture, and local (a working copy or session) with no venture folder, with Naive's name for it and one sentence saying that settings flow down and a lower level may tighten a rule but never loosen it |
| [`assignments.ts`](./assignments.ts) | What a venture's activity assignments (`operations/activity-assignments.json`, EE-172) mean for a function agent (EE-173): `assignedActivities` gives the catalog activities under the function's process groups that the venture has assigned, each with `performer`, `approval` and a `rule` in plain sentences (`ruleFor`), and `assignedSteps` marks a workflow step whose `activity` is assigned. `agentBrief` for a function agent in a venture carries both, and `naive agent run` lists them in the prompt. An assigned activity is one in the catalog or an APQC level 4 activity (EE-176): the brief lists APQC's first, with APQC's name, and each entry says where it is from. Each entry also says whether it is `assigned` or a `default` (EE-179): an activity the venture has not assigned, whose kind is a decision, a value, a commitment or a relationship, is a person's by default, and the venture's own assignment replaces the default. The gate does not enforce an assignment (not built). Tested in [`assignments-test.ts`](./assignments-test.ts) |
| [`run.ts`](./run.ts) | `naive agent`: `route "<task>" [--functions a,b] [--classes a,b] [--measure <id>] [--send] [--json]` says who takes a task; with no functions given it asks the judge to label the task ([`../classify-task.ts`](../classify-task.ts), EE-257), and with no judge or no consent it says so and asks for `--functions`, as before. `routeCli` is an Effect, because the site runs nothing: `routeTextEffect` carries the judge under it and this module's own command line is the edge that runs it (EE-125), and each refusal is a `CannotRun` holding the sentence the command prints. `list` shows every role (staffed or not in the venture), `brief <role>` prints how to act as it (`--json` gives the brief), and `run <role> "<task>"` builds the prompt from the brief and the task, opening with a `## Scope` section that declares the brief's scope level (EE-264), and hands it on stdin to `NAIVE_AGENT_CMD` (such as `claude -p`) with `MENTURA_ACTOR_ID` set to the role, in the venture folder. With no `NAIVE_AGENT_CMD`, `--print`, or in hosted mode, it prints the prompt instead. `spawn <function>-agent --task "<text>" [--skills a,b] [--ttl "2 hours"] [--writes a,b]` deploys a temporary digital worker of that agent ([`workers.ts`](./workers.ts), EE-235): a person's spawn activates it, runs it the same way and ends it as finished when the run returns, and an agent's spawn leaves it proposed and runs nothing until a person runs `naive workers activate`; `list` with a venture also shows its live workers. A function agent's prompt names the spawn and `naive due record --steps`, the two levers that keep extra skills and skipped work inside the system. `run --workflow <function>/<workflow>` says which workflow the task is, and the run is refused when that workflow's prerequisites are not met (EE-217, [`../prerequisites.ts`](../prerequisites.ts)), naming what is missing; `naive loop` passes it on every start. The prompt tells a function agent that a step is proven only by what it writes through the router under its session, to run a workflow with `naive workflow run`, and to check another agent's package with `naive runs verify` (EE-227). The CLI sets the exit code instead of exiting at once, so a long brief written to a pipe arrives whole. Tested in [`naive-agent-test.ts`](../../interfaces/tests/naive-agent-test.ts) |
| [`skill-suggest.ts`](./skill-suggest.ts) | Skill suggestion (EE-263): `suggestSkills(dir, role, task)` asks the judge a Choice over the skill groups the role may use (skipped when it has one), then a Choice over the picked group's skills, from [`skill-suggestion.questions.json`](./skill-suggestion.questions.json); `withSuggestedSkills(brief, s)` narrows the brief to the suggested skills with their SKILL.md text, or keeps every skill and says why. `naive agent run` and `mentura_agent_brief` with a task use it. Tested by [`skill-suggest-test.ts`](./skill-suggest-test.ts) |
| [`agents-test.ts`](./agents-test.ts) | Every function agent has its module's files and a reach that covers what its workflows write, handoffs included; the leads cover the 13 functions once; routing for one function, one portfolio and a one-way door |

## Digital workers

A digital worker (EE-235) is one role deployed as a running agent. Its states, events and rows are the worker kind, [`../kinds/worker.ts`](../kinds/README.md), on the venture graph's one machine (EE-300). Its record at `operations/workers/<id>.json` is its reach, and the router reads it fresh on every write. Only a person activates a worker, which is the hook the staffing gate uses (EE-236, [`../staffing.ts`](../staffing.ts)): `naive staffing apply --by <person>` activates the workers of the candidate a person chose.

```mermaid
stateDiagram-v2
  [*] --> proposed: propose (deploy)
  proposed --> active: activate (a person)
  active --> suspended: suspend
  suspended --> active: resume (a person)
  proposed --> ended: end or expire
  active --> ended: end or expire
  suspended --> ended: end or expire
  ended --> [*]
```

```mermaid
flowchart LR
  deployer["deployer: a person, a lead, or a function agent for itself"] --> plan["deployPlan: person role refused, sponsor a person, writes within role and deployer"]
  plan --> rec["operations/workers/id.json, proposed"]
  person["a person"] -->|naive workers activate| rec
  rec --> router["router write by the worker"]
  router --> reach{"workerReach: active, unexpired, globs inside the role's reach and the deployer's"}
  reach -->|inside| gate["gate, schema, provenance"]
  reach -->|outside or gone| refused["refused before the schema (worker-reach)"]
  lead["a lead"] -->|naive workers role| trole["temporary venture role"]
  trole -->|deployed promote_after times| decision["promote-role-id, an open decision"]
  decision -->|a person accepts: naive workers promote| durable["durable role"]
```

A worker's sandbox follows that table. Nothing is added to the worker's states. The sandbox id and generation are lines in `.naive/sandboxes.jsonl`, never fields of the worker record. `naive workers sandbox sync` applies each pending line once. Hosted, it refuses when no `agent` hook is registered. A laptop calls the `openshell` CLI, and `NAIVE_AGENT_CMD` stays as it is. A sandbox configured for automatic approval is not started, because a person decides every network rule. A create that fails after its sandbox exists deletes that sandbox before it reports the failure, and a resume deletes the stopped sandbox it replaces, so neither path leaves a sandbox behind once sync has run (the TLA+ model in [`docs/design/models/hosted-worker/`](../../../../../docs/design/models/hosted-worker/Worker.tla) and the Runtime view of [`AGENT_STACK_2026-12-01.md`](../../../../../docs/design/AGENT_STACK_2026-12-01.md)).

A pending rule becomes one open decision, `sandbox-<worker>-<hash>`, drafted by the framework, with options allow and deny. `naive workers sandbox proposals` files it. A rerun files nothing already filed. Only a person decides. Allow runs `openshell rule approve` and records the rule for that worker in `.naive/sandbox-rules.jsonl`. Deny runs `openshell rule reject --reason` with the person's reason. The worker record is not written, so `writes` stays as deployed, and `policyFor` still refuses a worker wider than its role. Before filing, `openshell-prover check` runs against the worker's boundary when it is installed, and that verdict is the decision's evidence. Without the prover the evidence is `not checked`. The boundary this path builds for the prover names no tool, because a rule is pending only for a host the policy does not already allow. MCP rules, a workspace sandbox, and the `mcp` network rule are not built.

```mermaid
stateDiagram-v2
  [*] --> proposed: deploy
  proposed --> active: a person activates, create sandbox
  active --> suspended: suspend, stop sandbox
  suspended --> active: a person resumes, delete the stopped sandbox, new generation
  proposed --> ended: end, delete when a sandbox exists
  active --> ended: end or expire, delete sandbox
  suspended --> ended: end or expire, delete sandbox
  ended --> [*]
```

```mermaid
flowchart LR
  provenance["provenance status change"] --> actions["sandboxActions, from the worker table"]
  actions --> policy["policyFor, then the prover when it is on PATH"]
  policy --> auto{"automatic approval off"}
  auto -->|on| refused["worker is not started"]
  auto -->|off| hook["agent hook: create, stop, delete"]
  hook --> log[".naive/sandboxes.jsonl"]
```

```mermaid
stateDiagram-v2
  [*] --> blocked: supervisor denies a request
  blocked --> proposed: pending rule
  proposed --> decision_open: one decision, class from the target
  decision_open --> approved: a person allows, rule recorded for the worker
  decision_open --> rejected: a person denies, reject with the reason
  approved --> [*]
```

A worker may name one APQC element (EE-302). The element is fixed once the worker is proposed. Its writes are the routes that element's steps write, from `elementWork` in [`../element-graph.ts`](../element-graph.ts), intersected with its role's reach and the globs on its record. The narrower set holds. A worker with no element keeps the reach it had. Its brief loads that element's skills and the decision classes its steps raise, from the same graph facts. Its own memory stays writable. `naive workers activate` reads the controls cell from `frameworkCells` in [`../anatomy/framework.ts`](../anatomy/framework.ts). An agent-performed element is activated when that cell is built or verified, and refused otherwise, and the refusal names the cell. A worker with no element, and an element a person performs, are activated as before. Practice and control still have no source. The shipped graph has no control node, so an agent-performed element stays refused until one exists.

```mermaid
flowchart LR
  activate["naive workers activate"] --> named{"the worker names an element"}
  named -->|no| allow["allow"]
  named -->|yes| who{"who performs the element"}
  who -->|a person| allow
  who -->|an agent| cell["frameworkCells, the cell whose part is controls"]
  graph["element graph"] --> cell
  cell -->|built or verified| allow
  cell -->|any other state| refuse["refuse, naming the controls cell"]
```

```mermaid
flowchart LR
  role["role reach"] --> cut["intersectWrites"]
  globs["record globs"] --> cut
  routes["element routes: the graph's step writes"] --> cut
  cut --> held["the narrower set, what the worker may write"]
  none["no element"] --> today["today's reach: record globs inside the role and the deployer"]
```

The function and lead specs, `brief.ts` and `reach.ts` read the team plan's roles and route globs from the record store's [`access.ts`](../../platform/access.ts).

## Teams

A team (EE-276, record type `team`, route `operations/teams/[id]`) is a long-lived group as Team Topologies defines it: one topology, a mission, what it owns (its bounded context, after Evans), a lead, seats for roles and its interactions with other teams. A seat is a role, held by a digital worker, a person, or nobody yet, and several seats may share a role. The team plan (`operations/team-plan.json`, EE-029) says which roles the venture needs and when; a team says who works together on what, so the two never hold the same fact.

```mermaid
flowchart LR
  team["operations/teams/id.json: topology, mission, owns, lead"] --> seat["seats: a role each"]
  seat -->|held by| worker["a digital worker of that role"]
  seat -->|held by| person["a person in people/people.json"]
  team -->|collaboration, x-as-a-service or facilitating| other["another team"]
  team --> owns["owns: functions, record types, routes; each record type and route owned once"]
  check["check-team.ts: teamErrors"] --> team
```

A worker may name its team (EE-277). `naive workers deploy <role> --team <id>` takes the team's first vacant seat of the role, so several workers of one role can work at once, each on its own team. Each worker keeps its own memory at `operations/workers/<id>/memory.json` (route `operations/worker-memory/[id]`): only it, while it has reach, and a person write it, and the router refuses every other agent (rule `worker-memory`). Its brief carries its team's mission and what the team owns, and its own memory and nobody else's.

`deploy` holds one venture lock, `.naive/workers.lock` (`WORKERS_LOCK`, taken with `withLockFileEffect` from [`../../core/provenance.ts`](../../core/provenance.ts)), from its plan through its worker record to its seat, and activates a person's deployment only after the lock is released, because activation takes no seat. So a second deployment plans only once the first is seated: it picks another worker id from the ids it now sees taken, and it sees the seat taken and is refused before it stores anything. The timeline lock that each provenance line takes is taken inside it, never around it. Before the lock, two deploys of one role onto one team with one vacant seat could both pass the plan, and then both write the seat (the last write won, and the other worker named the team while holding no seat on it, which `check-team.ts` reports) or the second was refused after its record was stored; two deploys of one task could also take one worker id. [`docs/design/models/team-seat/Seat.tla`](../../../../../docs/design/models/team-seat/Seat.tla) models the two deploys with the steps Plan, Store and Seat, Seat split into its read and its write as `takeSeat` does them. Without the lock TLC breaks a rule: `Bug.cfg` (one task) breaks `UniqueIds` at state 3 of 22 distinct states (both plan, both pick `w1`), and `BugSeat.cfg` (two tasks) breaks `StoredHoldsSeat` at state 9 of 30 (A plans, stores and reads the seat vacant; B plans; A seats; B stores, reads the seat taken and is refused, its record already stored), while `OneHolderPerSeat` alone breaks at state 9 of 31 (both plan, store and read the seat vacant, then both write it). With the lock `Fixed.cfg` and `FixedSeat.cfg` hold every rule over 11 distinct states each. Ending a worker writes only its own record: it frees its seat through the ended status `vacantSeat` reads, so it takes no lock, and the staffing plan's deployments go through `deploy` and take it there. [`worker-teams-test.ts`](../../interfaces/tests/worker-teams-test.ts) replays both bug paths on two fibers against the real code, the first deploy held just before its worker record until the second has planned or is waiting for the lock.

```mermaid
flowchart LR
  deploy["naive workers deploy role --team t"] --> lock[".naive/workers.lock held from plan to seat"]
  lock --> seat{"vacantSeat: a seat of the role no one holds, or an ended worker held"}
  seat -->|none| refused["refused: team-seat"]
  seat -->|found| rec["operations/workers/id.json, team t"]
  rec --> filled["team t's seat names id"]
  rec --> memory["operations/workers/id/memory.json"]
  worker["the worker"] -->|writes| memory
  person["a person"] -->|writes| memory
  other["another worker, a lead, a function agent"] -->|refused: worker-memory| memory
  memory --> brief["its brief: its team's mission and owns, its own memory"]
  filled --> brief
```

## Run and test

- `node packages/naive/src/engine/agents/agents-test.ts`, `node packages/naive/src/engine/agents/assignments-test.ts`, `node packages/naive/src/engine/kinds/worker-test.ts`, `node packages/naive/src/engine/agents/teams-test.ts`, `node packages/naive/src/interfaces/tests/worker-teams-test.ts` and `node packages/naive/src/interfaces/tests/workers-test.ts`; `node scripts/graph-lean.ts --check` checks the generated Lean tables and cases. `node test.ts` runs them all. The MCP tools are tested in [`mcp-agent-brief-test.ts`](../../interfaces/tests/mcp-agent-brief-test.ts).

## Time

A worker's reach, its spawn and end times and the brief's live workers read business time from the one clock, `nowIso()` in [`clock.ts`](../../platform/clock.ts) (EE-281), so a run with `NAIVE_NOW` set sees the simulated instant.
