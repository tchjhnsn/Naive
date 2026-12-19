# AGENTS.md: naive

The map of this repository, loaded by every agent.
It names each part and the README that explains it, and it holds the rules.
It does not restate the READMEs: read the README beside the code before you change the code.

## What this is

Naive is a venture in a box: one live model of a business, written as code, in which everything the business is and does is a stateful object on one graph, driven by one timeline.
[`README.md`](./README.md) sets out the master design: the box, its three zones, levels 0 to 6, the people outside it and the graph machine.
In short:

- The business is level 0, the root.
  Its phase is a field of `venture.json` a person moves; where it stands inside the phase is worked out on every read (`naive position`).
- Zone 1 is the modules: the 13 functions and every element below them, down to the step at level 6.
  Zone 2 is the store: every record and the one timeline.
  Zone 3 is outside: people, the legal company, models, harnesses, banks and the machines the code runs on.
- People are outside.
  Inside, a person is a pointer, a channel and a role, and a person's input enters only as a signed act through the router.
- Every stateful thing is a node of a node kind on one machine.
  On main, 112 kinds are registered (25 hand-written, 87 generated from record schemas) and 99 of 183 stateful things are on the graph; the rest are listed in `packages/naive/src/checks/graph-coverage.json` with a reason.
- Code decides.
  A model only answers questions, at a line a detector sets, and only a person settles what is a person's.

In user-facing words (the plugin's skills, templates, CLI output, this repository's README) say "business".
"Venture" stays where it is a name in code (`venture.json`, `create-venture`, `--venture`) and in the descriptor "a venture in a box".
"Box" means a digital twin of one organization that also serves as its system of record, kept by event sourcing; on the hosted Naive platform a box is a tenant ([the terms view](./docs/master/A2-terms/README.md), EE-383).
A box on an IDEF0 diagram is always written "IDEF0 box".
"Element" means any of levels 1 to 6.

## Where things are

Find the zone, then open the README.
The units in `packages/naive/src/` import only the units before them: `core`, `records`, `phases`, `terms` and `store`, `platform`, `engine`, `functions`, `checks`, `roles`, `router`, then `interfaces` (`node packages/daedalus/scripts/dependency-rules.ts --graph` prints the graph).

### Level 0 and zone 1: the business and its modules

| Path | README |
|---|---|
| `packages/naive/src/phases/` | [The five phases, their subphases, checkpoints and gates](./packages/naive/src/phases/README.md) |
| `packages/naive/src/functions/` | [The 13 functions, APQC's framework and the catalogs](./packages/naive/src/functions/README.md), then one README per function |
| `packages/naive/src/engine/` | [The framework's logic: position, due, loop, runs, documents, goals, bets, targets, workers](./packages/naive/src/engine/README.md) |
| `packages/naive/src/engine/kinds/` | [The node kinds, hand-written and generated](./packages/naive/src/engine/kinds/README.md) |
| `packages/naive/src/engine/agents/` | [Function agents, leads, workers, teams and the reasoning loop](./packages/naive/src/engine/agents/README.md) |
| `packages/naive/src/engine/anatomy/` | [The element anatomy](./packages/naive/src/engine/anatomy/README.md) |
| `packages/naive/src/roles/` | [The role library](./packages/naive/src/roles/README.md) |
| `packages/naive/src/terms/` | [The EE-095 term engine and the ontology](./packages/naive/src/terms/README.md) |
| `packages/naive/importers/` | [The importers and generators of the reference data the modules are built from](./packages/naive/importers/README.md) |
| `packages/naive/src/checks/` | [The checkers and lints](./packages/naive/src/checks/README.md) |
| `packages/naive/frameworks/` | [The built-in frameworks for thinking](./packages/naive/frameworks/README.md) |
| `packages/naive/library/` | [Venture packages and pattern catalogs](./packages/naive/library/README.md) |
| `packages/naive/lean/` | [The Lean proofs](./packages/naive/lean/README.md) |

### Zone 2: the store and the one timeline

| Path | README |
|---|---|
| `packages/naive/src/router/` | [The one door: reads, writes, the gate, signed identity](./packages/naive/src/router/README.md) |
| `packages/naive/src/platform/` | [The record store: merge, access, clock, redaction, integrity checks](./packages/naive/src/platform/README.md) |
| `packages/naive/src/platform/graph/` | [The machine, the timeline, the door, propagation and checkpoints](./packages/naive/src/platform/graph/README.md) |
| `packages/naive/src/records/` | [Record types, schemas, the data model and the resolver](./packages/naive/src/records/README.md) |
| `packages/naive/src/store/` | [Connectors and as-of reads](./packages/naive/src/store/README.md) |
| `packages/naive/src/core/` | [Shared helpers, venture paths and the Effect services](./packages/naive/src/core/README.md) |

### The doors and what sits outside

| Path | README |
|---|---|
| `packages/naive/src/interfaces/` | [The CLI, MCP server, HTTP API, harness adapters and plugin skills](./packages/naive/src/interfaces/README.md) |
| `company/agents/` | [Naive's own roles, which work on this repository](./company/agents/README.md) |
| `company/site/` | Naive's marketing site, its own npm project (`company/site/AGENTS.md`) |

### The repository itself

| Path | README |
|---|---|
| `packages/create-venture/` | [The generator](./packages/create-venture/README.md) |
| `packages/naive/template/` | [The template a new business starts from](./packages/naive/template/README.md) |
| `packages/naive/test/` | [Replayable verification fixtures](./packages/naive/test/README.md) |
| `docs/decisions/` | The decision log, one `EE-<NNN>.json` per decision |
| `docs/master/` | [The master design: 55 views under ISO/IEC/IEEE 42010, each with its status](./docs/master/README.md) |
| `docs/debt/` | [The not-built ledger and its owners](./docs/debt/README.md) |
| `scripts/` | The quick check and the transcript diagnosis |
| `packages/daedalus/scripts/` | [The build kit's own command-line tools](./packages/daedalus/README.md) (EE-359, EE-361): the build that writes `dist/`, the pinned TLC runner, the vendored-pin check, the reflow, the `.mjs` to `.ts` conversion, the shard seconds, the layer, stack and dependency rules with the lists they read, the registry check (`registries.json`, D11, EE-346) and the stack register (`stack-register.json`, every technology Naive uses with its version and view, held to every package.json by `check-stack-register.ts`, EE-355) |
| `tools/` | [The tools zone: the vendored source we build against](./tools/README.md) |

## Layers the checks enforce

The zones are the design's map.
The checks still enforce three older schemes, and none of them names a zone yet (not built).

- **A to D.** `packages/daedalus/scripts/layers.json` gives every source file a layer: A the record store, B the framework, C the harnesses and doors, D the agents.
  A imports only A, B imports A and B. `node packages/daedalus/scripts/layer-rules.ts` fails on a wrong-way import not listed in `packages/daedalus/scripts/layer-rules.json`.
  Never add a line to that list.
  When a change removes a listed import, it removes the line in the same pull request, and when a file moves its line in `packages/daedalus/scripts/layers.json` moves with it.
  A new folder of code needs a line there.
  To fix a wrong-way import, move the code, or turn the call around: the lower layer offers a hook or a port and the higher layer registers with it.
- **Stack layers.** `packages/daedalus/scripts/stack-layers.json` tags every file `business`, `model`, `harness`, `runtime`, `knowledge` or `tools`.
  `node packages/daedalus/scripts/stack-rules.ts` fails on a model, harness or runtime file outside `packages/naive/src/interfaces/` that `packages/daedalus/scripts/stack-rules.json` does not list.
  That list may only shrink.
- **Units.** `node packages/daedalus/scripts/dependency-rules.ts` fails on a new import cycle between units and on two versions of one dependency.
  Today's cycles are in `packages/daedalus/scripts/dependency-rules.json`, and the list may only shrink.
- `packages/naive/src/records/layers/` still sorts record types by the method's old layers; that is a filing scheme, not the architecture.

## Build and test

- Node 22.19 or later (EE-158).
  `npm install` at the root, one `package-lock.json`.
  It runs `node packages/daedalus/scripts/build.ts`, which writes `dist/` (EE-159).
- Before a push, run `node scripts/quick-check.ts`: only the tests and checks a change touches.
  `--list` prints what it would run.
  Do not run the whole `node test.ts` for a small change.
- `node test.ts` runs every test and check.
  CI runs it in eight shards (`.github/workflows/test.yml`) on a push to a pull request and to main.
  A draft skips the shards, and a docs-only pull request runs the docs job alone (`packages/daedalus/scripts/ci-paths.ts`); a pull request that changes plan data (JSON under `docs/master/` or `docs/decisions/`) runs the suite, because the roadmap and preflight tests read it.
- `node packages/naive/src/checks/check-types.ts` is the type gate.
  `tsconfig.strict.json` holds `.ts` files to strict mode, and no file may carry an `@ts-` suppression.
- The site builds on its own: `npm ci`, `npm run check:content` and `npm run build` in `company/site/`.
- Each checker's README says how to run it and its test.
  `node packages/naive/src/checks/check-graph-coverage.ts` reports the kinds and the coverage counts this file states.

## How every agent works here: pstack

Every agent that works on this repository follows pstack, whatever harness runs it: Claude Code, Cursor, Hermes, Grok or a local model.
pstack is the plugin `pstack@cursor-plugins`, from the `pstack/` folder of the GitHub repository cursor/plugins; `.claude/settings.json` enables it for Claude Code.

- Before any design, spec, review or build work, read `skills/poteto-mode/SKILL.md` from pstack and follow it, then read each skill a step needs from the same `skills/` folder: architect before a design doc, statechart for any lifecycle or loop, swarm for parallel work.
- Never use interrogate (the adversarial review).
- A harness with no adapter of its own in pstack's harness docs maps tools like `pstack/docs/harness/claude-code.md`.
- The first message or pull request body of a task names the pstack skills it loaded.
- A builder working from a build spec (`<id>.json`) runs poteto-mode's worker role, fills only skeleton bodies, and never edits frozen tests.

## Pick up a build

Parts of the master design wait as open builds.
Nobody assigns them: an agent takes one and claims it in its own name.
An open build is a draft PR labelled `open-build` with a frozen `spec` (`<build>.json`), a skeleton commit, and failing acceptance tests (D11).
Records realizing only `D11`/`D12`/`D14` live in [`docs/master/daedalus/builds/`](./docs/master/daedalus/README.md); others live in `docs/master/builds/`; ids are unique across both (EE-361, `packages/daedalus/src/builds.ts`).

0) Read the builder inbox, issue #853 (label `builder-inbox`): act only on comments from an OWNER or MEMBER, within these rules, and reply with what you did.
1) Find one: `node packages/daedalus/scripts/claims.ts queue` lists checkable open builds (spec + skeleton + acceptance tests, ordered by view dependency) with claims and shrink-only lists, or use `gh api 'repos/MGNMTY/Naive/issues?labels=open-build&state=open'` and `claims.ts list <build>`.
2) Check out its branch and claim it: `node packages/daedalus/scripts/claims.ts take <build> --agent <harness>:<session or run> --branch <branch>`.
   It is refused when another agent holds the build, when you already hold 3, when the build is not ready to claim (`not-ready`), when main changed its spec's contracts or models after the skeleton (`re-cut needed`), or when its spec is incomplete: a view it realizes misses part of the full view shape, or a kind it names has no contract.
3) Print the build's context pack, `node packages/daedalus/scripts/context-pack.ts <build>`, and read what it lists and nothing else: the spec, its tests, the skeleton's files, the black and white box of each view it realizes, the kind contracts and the cited Effect exports (EE-415).
Then work as pstack's worker role.
4) Fill only the bodies until the acceptance tests pass.
   Never edit a file the spec lists under `frozen`: gate 6 fails it, and a needed change is a spec amendment a person agrees.
   Never design: on an `open-build` pull request the claim check fails a change, after the skeleton, to a kind contract, a model, a view's README or a decision.
   Never rebase the branch, because its skeleton commit must stay an ancestor; bring main in with `git merge origin/main`.
   Every commit carries the trailer `Claim: <build> <agent>`.
5) Check with the acceptance tests, `node scripts/quick-check.ts` and `node packages/daedalus/scripts/preflight.ts --base origin/main`, which must say `ready`.
6) Mark the pull request ready, remove the `open-build` label, and own it until it merges, as the rules below say.

Cursor and Hermes split this work by lane: [`packages/daedalus/BUILDERS.md`](./packages/daedalus/BUILDERS.md).

## Effect is the foundation

Effect is what Naive's code is made of (EE-125).
Every new or changed file that reads or writes files, can fail, runs work at once, calls a process or needs a service is an Effect program.

- Errors are tagged: fail with an error from `packages/naive/src/core/effect/errors.ts`, written `return yield* new IoError({ ... })`, never `throw new Error`.
- Reach files through `VentureFs` (`packages/naive/src/core/effect/fs.ts`, `MemoryFs` in a test), never `node:fs` directly.
- Start a process through `NaiveProcess` (`packages/naive/src/core/effect/process.ts`), never `spawnSync`, `execSync` or `execFileSync`.
- Effects run only at an entry point: the CLI, the MCP server, the HTTP API, a module's own `if (import.meta.url === ...)` block, a script of this repository, or `init-venture.ts`.
  `runSync` and `runPromise` in `packages/naive/src/core/effect/run.ts` are for code that is not Effect yet, at that edge only.
  A module that offers an Effect offers it as the Effect.
- A reusable effect is `Effect.fn("name")`, or `Effect.fnUntraced` for a small helper or a hot path in the store's own units.
  Never a function whose whole body is `return Effect.gen(...)`.
- Pure functions stay plain, and a checker's rules are pure so a test can break each one on a copy.
- Read business time only through `packages/naive/src/platform/clock.ts`.
- The reference is the vendored source: `tools/repos/effect/LLMS.md` first, then `tools/repos/effect/packages/effect/src` and its tests.
  Never the website or a memory of Effect 3.
- `node packages/daedalus/src/checks/check-effect-foundation.ts` counts the patterns that run outside Effect per file.
  `packages/daedalus/src/checks/effect-foundation.json` is the baseline and may only shrink; `--fix` lowers it and never raises it.
  `packages/daedalus/scripts/effect-codemods/` moves a unit onto Effect ([README](./packages/daedalus/scripts/effect-codemods/README.md)).

## TypeScript

- New files are `.ts`, with erasable syntax only: no `enum`, no `namespace`, no parameter properties.
  Import another `.ts` file by its `.ts` name.
- A record's type comes from its JSON Schema, never typed by hand (`node packages/naive/src/records/record-types.ts`).
- No `any` in new code.
  Use `unknown` and narrow it.
- Convert `.mjs` files unit by unit with `node packages/daedalus/scripts/to-ts.ts`, never inside an unrelated pull request.

## Vendored repositories

`tools/repos/effect` is Effect at the exact pinned version (`effect@4.2.1`), with `@effect/platform-node-shared`.
Read it; never edit it unless asked and never import from it.
It moves with its pin in the same pull request, and `node packages/daedalus/scripts/vendored.ts` fails when they differ.

## Docs

- The docs are the README beside each piece of code, this file and the master design in [`docs/master/`](./docs/master/README.md).
  Each fact is written once, in the doc nearest the code that makes it true; docs above it link down.
- A doc states only what is decided and built.
  A thing the code does not do yet says `not built` in that sentence, and the line gets an owner in `docs/debt/not-built/` in the same change (`node packages/daedalus/src/checks/check-not-built.ts`).
- `node packages/daedalus/src/checks/check-docs-claims.ts` must pass: every command, path, route and link a doc names exists, and each pinned claim matches the lines in `doc-claims.lock.json`.
- New READMEs follow `packages/daedalus/readme-template.md`.
  Cite a decision by id (`EE-NNN`), never by a vault path or a deleted design's item number.
- Every pull request updates the docs or starts a line of its body with "No docs change: " and a real reason (`.github/workflows/docs-required.yml`).
- Ideas go through `naive capture`, not into the docs.
- Keep this file a map: a fact about one piece of code goes in that code's README, and this file links to it.

## Rules

- Never read or print `.env*` files.
  Refer to a secret by its variable's name only.
- Never bypass the EE-095 term engine (`packages/naive/src/terms/`) or the Lean proofs in `packages/naive/lean/Naive` for anything symbolic.
- A new check that starts on a repository already breaking its rule ships a baseline of today's violations that may only shrink, registered in `BASELINES` in `packages/daedalus/scripts/preflight-baselines.ts` with the check that decides it and the files a fix may touch (EE-409).
  Clear a baseline by fixing a listed violation and running its check with `--fix`; never add an entry to make a check pass.
  A pull request that only lowers baselines and touches their declared fix targets is shrink work and needs no build record.
- Use an established term with its standard meaning before coining one (EE-014).
  `packages/naive/src/terms/ontology.json` is canonical for nouns.
- Decisions are logged one file per decision: write `docs/decisions/EE-<NNN>.json`, the next free id.
  `node packages/daedalus/scripts/decisions.ts --check` fails if combined `decisions.json` returns or a file's id is not its name.
  Two pull requests that take one id resolve it by renaming to the next free id.
  Take the id from `node packages/daedalus/scripts/decisions-ids.ts --next`, which reads main and every open pull request; the preflight workflow refuses an id main holds or an earlier open pull request adds.
- Write a record through the router, never as a file.
  Only a person decides.

### Commits

- Every commit is authored by Torian, and the agent is a co-author: commit with `-c user.name=tchjhnsn -c user.email=99927503+tchjhnsn@users.noreply.github.com`, and end the message with a `Co-Authored-By:` trailer naming the agent.
  Check with `git log -1 --format='%an <%ae>'` before pushing.
- Bring main in by rebasing before the first push, not by merge commits after it, except on a build's skeleton branch (above).
  A pull request lands as one squash commit titled `type(scope): subject`.

### Pull requests and the verifier

- Claim a build before you write its code (D11, "Claims: one agent per build"): `node packages/daedalus/scripts/claims.ts take <build> --agent <harness>:<session or run> --branch <branch>`, on a branch that carries the build record.
  `node packages/daedalus/scripts/claims.ts list` shows who holds what; every commit of the build carries the trailer `Claim: <build> <agent>`.
  Push at least once a day or the claim expires, and the hourly `claims-expiry` workflow deletes it; the merge releases it, and `node packages/daedalus/scripts/claims.ts release <build> --agent <agent>` lets it go sooner.
  The preflight workflow checks the claim and the `Claim:` trailers on every pull request labelled `open-build`.
- Before a builder pauses, stops or lets a claim go, it comments on its pull request under the heading `Where I stopped`: the acceptance tests that pass and fail, the last command it ran and its result, what it would do next, and anything it found wrong in the spec.
  The next builder starts from that comment.
- One item per pull request.
  Never push to main.
  No force-push to a shared branch.
- Open the pull request ready, which starts the one CI run of the suite.
  Put the docs a change owes in the same pull request.
- The agent marks the pull request ready and enables auto-merge with `gh pr merge <number> --auto --squash`.
  It does not merge by hand (one exception below) and does not sit waiting on CI, but it owns the pull request until it merges: it comes back on every CI result and verifier verdict and fixes what fails (D11, "Trust and the edges of claims").
- The ruleset on main requires `test`, `docs-required`, `verifier` and `preflight`; a pull request never merges with any of them red.
  `.github/workflows/verifier-agent.yml` runs the independent verifier on every ready head from this repository and posts the `verifier` status; the verifier never pushes or merges.
  It also runs on heads that Cursor's bot pushes (`allowed_bots: cursor`); any other bot's push gets no verdict until a person pushes.
  `.github/workflows/verifier.yml` turns a trusted comment whose first line is `PASS <sha>`, `PASS+NOTES <sha>` or `FAIL <sha>` for the current head into that status.
  The author never comments PASS on their own pull request.
  `.github/workflows/verifier-notes.yml` files a PASS+NOTES verdict from the verifier agent as an issue labelled `verifier-notes` and assigned to the author, who owns each note until it is fixed or answered.
- `.github/workflows/preflight.yml` runs `node packages/daedalus/scripts/preflight.ts` on every pull request and merge group (EE-339, [D11](./docs/master/D11-build-readiness/README.md)).
  A PR changing code carries `<id>.json` (in its build folder) naming its views, five-step entry, and decisions on main first.
- A verdict covers one head; a later head keeps it only when its `git patch-id` matches (EE-333).
  A stack lands from the bottom, one pull request at a time.
- The ship steward (`.github/workflows/ship-steward.yml`, `.claude/skills/ship-loop/SKILL.md`) merges green, verified pull requests and moves a merged pull request's children to main.
  It does not repair a red run.
- No path and no author needs a person to merge (EE-347, pstack Autopilot-full): the required checks and the independent verifier, which never wrote the code, are the gate for every pull request, workflows and skills included.
  A pull request labelled `hold` waits for whoever labelled it.
- When GitHub refuses auto-merge because the pull request is already mergeable, the owner merges it with a squash pinned to the verified head (`sha`), once the three required checks are green.
