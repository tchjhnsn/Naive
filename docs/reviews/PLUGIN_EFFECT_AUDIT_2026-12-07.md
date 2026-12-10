# Plugin setup PRs: Effect and graph audit

Read-only audit of twelve PRs against the two standing rules in AGENTS.md: code that reads or writes files, can fail, or needs a service is an Effect program over `VentureFs` failing with the tagged errors in `packages/naive/src/core/effect/errors.ts`, and everything with a state is a node kind on the venture graph machine or is listed in `packages/naive/src/checks/graph-coverage.json` with a reason. The graph half is clean across all twelve: every new kind (role, document, permission, connection) is a pure table over `machine.ts` with pure transition helpers, and each PR that adds a status field moves its key from exceptions to covered in `graph-coverage.json`. The Effect half splits sharply by layer. The new node kinds and the new pure measurement code (`platform/access.ts`, `kinds/permission.ts` rights helpers, `records/views.ts`-style predicates, `check-roles.ts` problem functions) need no Effect and are correct as plain functions. The new interface modules in #417 and #421 are genuine Effect programs over `VentureFs` with provenance-correct writes and `direct-writes.json` entries. The shortfalls cluster in three places: new engine modules that reach for `node:fs` directly and use `try { JSON.parse(readFileSync(...)) } catch { return null }` as their read idiom (`engine/permissions.ts` in #410 and #416, `engine/role-tools.ts` in #420, a third copy of the `it/connections` reader), one architectural seam where #410 gives the layer-A graph door a synchronous disk-I/O channel that the router's Effect write path then calls, and one entry-point break where #419 calls `runPromise` from an exported library function. The `Effect.fn` versus `(..) => Effect.gen` point in the brief is a documentation and code disagreement rather than a defect class: the repository is 73 files of bare `Effect.gen` wrappers to 13 using `Effect.fn`/`fnUntraced`, so I report the new wrappers as a tiny mechanical fix and name the two places (`folders.ts`, `rules.ts`) where a named `Effect.fn` would actually earn an EE-121 trace span.

Verified in the vendored Effect 4.1.5 source where a claim depends on it: `repos/effect/LLMS.md` lines 15-18 for the `Effect.fn` guidance and the "avoid manual parsing, use Schema" guidance, and `repos/effect/packages/effect/src/internal/effect.ts` (`gen` at line 1290, `fromIteratorUnsafe`) for the fact that a failed yielded effect is returned as the effect's failure and `iter.throw()` is never called, so a JavaScript `try/catch` around a `yield*` cannot see an Effect failure.

Sizes: tiny means one or a few lines in one file; small means one function or one module; medium means a module plus its callers; large means a cross-cutting change with many call sites.

---

## #402 role kind (merged, content landed via #411)

The merge commit `771130ab` is an empty squash: its tree equals its parent's, because #411 (`16de1f58`) landed first carrying #402's commits. I audited #402's real file list from `gh api repos/tchjhnsn/Naive/pulls/402/files` (20 files, 445 added, 33 removed) out of #411's diff.

### Nothing to fix

`packages/naive/src/engine/kinds/role.ts` (160 lines, new) is entirely pure: `STATUSES = ["proposed","temporary","durable","retired"]`, `Phase = "absent" | RoleStatus`, five events (propose, adopt, promote, retire, drop), `retired` absorbing, `promote` person-only with `refuse_rule: "door-elsewhere"`, `retire` and `drop` `person-originates`, plus the pure `statusOf`, `transition`, `eventBetween` and `roleAdmission`. No file system, no throws, no service. A node kind table is exactly the kind of code that should stay plain.

`packages/naive/src/engine/agents/workers.ts:633-634,683-685` uses `yield* new Refused({ rule, message, hint })` inside the Effect write path, which is the correct tagged-error form.

The authority, decisions and admit deltas carried under this PR are pure table and predicate changes.

---

## #409 document kind and binds edge (merged, `3a6b97fa`)

### Findings

**`packages/naive/src/engine/kinds/document.ts:267` — `throw new Error` inside an otherwise pure function.**

```
if (!k) throw new Error(`no document kind ${kindId}: ${c.kinds.map((x) => x.id).join(", ")}`);
```

This sits in `rungStates`, which is pure except for this line. The repository already has a better idiom for exactly this shape: `packages/naive/src/engine/anatomy/cells.ts:83` returns a tagged union, `{ _tag: "RuleDefect", ... } | { _tag: "Rule", rule }`, for the same "the catalog should have this and does not" defect, so the caller decides whether it is a programmer error or a report line.

Fix: return `{ _tag: "KindMissing", kind: kindId, known: c.kinds.map((x) => x.id) }` alongside the success case, matching `cells.ts`, or return `null` and let the one caller report it. No Effect needed, because the function takes the already-loaded catalog.

Size: small.

Mitigating: `packages/naive/src/platform/graph/machine.ts:51-53,471,501` also throws on programmer-error inputs, so there is precedent for throwing on a malformed shipped table. The difference is that `cells.ts` shows the repository has since moved to the tagged-union form for catalog defects.

### Fine as-is

`packages/naive/src/engine/kinds/document.ts` otherwise: five states (missing, drafted, approved, stale, published), four events, the `below-approved` and `publicly-committed` guards, and the pure `transition`, `claimedStatus`, `changedRecords`, `rungEvents`, `unmetStatus` and `unreadySections`. Pure, correct, no Effect wanted.

`packages/naive/src/checks/check-documents.ts:144-168` (`requireErrors`, `statusValues`): pure predicates over schemas the caller already loaded.

`packages/naive/src/engine/kinds/document-test.ts:11-12,138-139` node:fs hits: test-only, and the test reads shipped catalog files.

Graph hygiene: the document kind is registered and its status key is covered.

---

## #411 function agents as roles (merged, `16de1f58`)

### Findings

**`packages/naive/src/engine/agents/function-spec.ts:147-149` — three `throw new Error` in a function that does disk I/O.**

`functionAgentRole(id)` calls `loadRoles()`, which reads the role library through synchronous `node:fs`, then throws an untyped `Error` when the role, its folder or its file is missing. So this is not a pure-function programmer-error throw: it is a failing I/O operation signalling with an untyped exception.

The cost is visible downstream. #421's `packages/naive/src/interfaces/rules.ts:85` is forced into `const agentOf = (fn: string) => { try { return functionAgent(fn); } catch { return null; } };`, which is try/catch as a lookup.

Fix: change the signature to return `Role | null` so the #421 caller becomes `functionAgent(fn) ?? null`. If the function later becomes an Effect over `VentureFs` (it reads the shipped library, so this is optional), the failure is `new NotFound({ what: "role", path: at })` from `core/effect/errors.ts`, read with `readJson` from `core/effect/fs.ts`.

Size: small for the signature plus the #421 caller; medium if every caller in `function-spec.ts` is converted.

Note: lines 163, 173, 214, 224-225, 324 and 327 of the same file already throw. That is the module's pre-existing style, so only the three new lines are counted here, and the fix is worth doing because #421 demonstrates the downstream cost.

### Fine as-is

`packages/naive/src/engine/decisions.ts:591-596` — the added `existsSync(f)` and `load(f)` in the merge path. `mergeDecision` is a pre-existing plain synchronous function using `existsSync`, `load` and `mkdirSync` throughout (lines 553, 566, 582), and `decisions.ts` already carries a `direct-writes.json` entry. New lines in an established synchronous module are consistent, not a new shortfall.

`packages/naive/src/engine/element-graph.ts` role and `runs` edges, `packages/naive/src/roles/roles.ts`, `packages/naive/src/checks/check-roles.ts`, `packages/naive/src/engine/authority.ts` changes: pure graph and predicate code.

Graph hygiene: no new status field.

---

## #414 hidden store layout (merged, `fd6a894a`)

### Findings

**`packages/naive/src/core/venture-paths.ts:145-152` — nested try/catch as control flow for a missing file, plus `JSON.parse` with no decode.**

```
try { m = statSync(f).mtimeMs; } catch { f = join(dir, BUSINESS); try { m = statSync(f).mtimeMs; } catch { return "flat"; } }
...
try { const l = JSON.parse(readFileSync(f, "utf8")).layout; ... } catch {}
```

Two problems. First, "the file is not there" is the expected case here, and `VentureFs.stat` in `core/effect/fs.ts` already returns `null` rather than failing, precisely so a caller does not need an exception for it. Second, `JSON.parse(...)` returns `any`, so `.layout` typechecks against nothing; `readJson` returns `unknown`, which forces a narrowing.

Fix as Effect: `layoutOf` becomes `Effect.fnUntraced(function* (dir) { const s = yield* fs.stat(file); ... const v = yield* readJson(file).pipe(Effect.catchTag("NotFound", () => Effect.succeed(null))) ... })`. That is large, because `layoutOf` is called synchronously from hundreds of sites across the CLIs and checkers. A cheap local fix that keeps the module synchronous: `existsSync` guards instead of the two `statSync` try/catches, and a narrowing read of the parsed value instead of `.layout` on `any`.

Size: large as Effect, tiny as the local `existsSync` plus narrowing fix.

Mitigating: the single try/catch and the `node:fs` use were pre-existing. This PR extended them.

**`packages/naive/src/engine/migrations/hidden-layout.ts:83` — `JSON.parse` to an implicit `any` that no gate catches.**

```
const v = JSON.parse(readFileSync(vfile, "utf8"));
```

Then `v.layout = "hidden"` and `v.functions = {}` typecheck silently. `tsconfig.strict.json` does not catch an `any` from `JSON.parse`, and `eslint.config.mjs:40` enables only `@typescript-eslint/no-unused-vars`, with no type-checked rules, so `no-unsafe-assignment` and `no-unsafe-member-access` never run.

Fix: read through `readJson` (returns `unknown`) and narrow, or at minimum annotate `const v = JSON.parse(...) as Partial<Venture>`.

Size: tiny for this file. The structural fix (turn on `@typescript-eslint/no-unsafe-assignment` in `eslint.config.mjs`) is medium, because it will light up existing code.

### Fine as-is

`packages/naive/src/engine/migrations/hidden-layout.ts` (93 lines, new) as a whole, despite being all synchronous `node:fs` (`existsSync`, `mkdirSync`, `readdirSync`, `readFileSync`, `renameSync`, `rmdirSync`, `statSync`, `writeFileSync`) with recursive `prune` and `walk`. It is a verbatim copy of the shape of `packages/naive/src/engine/migrations/src-layout.ts:76` and `structured-layout.ts:60`, and the PR correctly adds its `direct-writes.json` entry (`"writes": 2`, with the reason "Cannot move yet: the rename that moves files to the new layout..."). Converting the migrations folder is its own unit of work, not this PR's. Stated honestly: this adds 93 lines to that debt.

`packages/naive/src/core/venture-paths.ts:159` `isVentureDir` using `existsSync` twice: consistent with the module, and it is the function #417 then uses to repair call sites.

`packages/naive/src/records/routes/routes.ts:361,368` — `try { vid = load<Venture>(ventureFile(d, "venture.json")).id; } catch { vid = basename(d); }`. Only `join(...)` became `ventureFile(...)`; the try/catch shape is pre-existing.

`packages/naive/src/router/orchestration/releases.ts:132` `writeFileSync`: a pre-existing write whose body changed to `storeIgnore(layoutOf(dir))`.

`hiddenPath`, `hiddenLogical` (pure inverses), `storeIgnore`: pure.

Graph hygiene: `layout` is a classification, not a lifecycle, so its absence from `graph-coverage.json` covered is right.

### Cross-cutting risk this PR documents about itself

The PR body states that "every checker, lint and CLI that finds a venture by a venture.json at the top of the folder (166 files hold that path today)" does not see a hidden venture. #417 repairs some of those call sites with `isVentureDir` and `ventureFile`; #420's new `check-connections.ts` code reintroduces a hardcoded `join(d, "venture.json")`. See the cross-PR section.

---

## #410 permission kind (open, `claude/permission-kind-1796700000`, base main, mergeable_state blocked)

### Findings

**`packages/naive/src/engine/permissions.ts:27` — `node:fs` imported into a brand-new engine module.**

```
import { existsSync, readFileSync, readdirSync } from "node:fs";
```

This is a new 149-line module, not an extension of an existing synchronous one, so it is the clearest case in the set for being written as Effect from the start. Fix: `VentureFs` (`fs.exists`, `fs.list`) and `readJson` from `core/effect/fs.ts`.

Size: small to medium, depending on how many callers follow.

**`packages/naive/src/engine/permissions.ts:39-48` — `readPermission` casts an unparsed value and swallows two different failures.**

```
try {
  const rec: Permission = JSON.parse(readFileSync(file, "utf8"));
  ...
} catch { return null; }
```

Two defects. The cast to `Permission` is not a decode, so a malformed record flows on as if it were typed. And the catch cannot tell "the file is not there" from "the file does not parse", so a corrupted permission reads as no permission.

Fix:

```
const readPermission = Effect.fnUntraced(function* (dir: string, role: string) {
  const v = yield* readJson(permissionFile(dir, role)).pipe(
    Effect.catchTag("NotFound", () => Effect.succeed(null)),
  );
  ...
});
```

`readJson` already maps a `JSON.parse` failure to `ParseError({ path, cause })`, so catching only `NotFound` lets a real parse failure surface. The idiom is at `packages/naive/src/core/effect/config.ts:31`, which does `fs.readText(path).pipe(Effect.catchTag("NotFound", () => Effect.succeed("{}")))`.

Size: small.

**`packages/naive/src/engine/permissions.ts:69-75` — `readVentureDelegation` turns a documented refusal into a silent null. This is a correctness bug, not only style.**

```
try { return readDelegation(file); } catch { return null; }
```

`venture-paths.ts` documents `readDelegation` as "Throws on an extends it cannot honor; a caller that catches it must refuse". Returning `null` instead makes `grantError` (around line 80) report "rests on no grant, because this business keeps no governance/delegation.json" for a business whose delegation exists and has a broken `extends`. The operator is told the wrong thing, and the check passes where it should refuse.

Fix: let the failure out as a tagged error (`Refused({ rule: "delegation-unreadable", message, hint })` or `ParseError`), or return a third result (`"broken"`) that `grantError` refuses on. Either way the message must say the delegation is unreadable, not absent.

Size: small.

**`packages/naive/src/engine/permissions.ts:141-148` — `readPermissions` swallows every `ParseError`.**

```
try { out.push(JSON.parse(readFileSync(join(folder, f), "utf8")) as Permission); } catch { /* a file that does not parse is reported by validate.ts */ }
```

The comment is a reasonable defence, but it means this reader's own callers see a short list with no indication why. Fix: collect the `ParseError`s from `readJson` and return them beside the records, so a caller can report them.

Size: small.

**`packages/naive/src/engine/permissions.ts:97,125` — `reachCheck` and `ceilingErrors` do disk I/O inside what reads as pure measurement.**

Both call `readVentureDelegation`. The module's own doc comment explains why a role's reach arrives as the `reachOf` parameter rather than being read inside. The delegation should arrive the same way.

Fix: add the delegation as a parameter, so both functions are pure and the boundary reads it once. #416 moves in exactly this direction with its `RightCeiling` type, so this is the direction the author already chose.

Size: small, and it unblocks the next item.

**`packages/naive/src/platform/graph/admit.ts:156,168,178` — the architectural finding: the layer-A graph door becomes a synchronous-disk-I/O channel, and the router's Effect write path calls it.**

This PR adds `where: { readonly dir: string | null }` to `RecordDecoder`, `admitRecord` and `admitWrite`. Then `packages/naive/src/engine/agents/workers.ts:849-850` registers:

```
(before, after, actor, where) =>
  permissionAdmission(before, after, actor, reachCheck(where.dir, before, after, (role) => derivedReach(role, where.dir)))
```

`admit.ts` is layer A and imports only `machine.ts`, which is correct on paper. But the decoder it now invokes reads the disk synchronously, and `packages/naive/src/router/router.ts:620-625` calls the door from inside the router's Effect write path, which itself correctly does `yield* fs.exists(...)` and `yield* readJson(...)`. So the write path has two file systems: the service one it was converted to use, and a hidden synchronous one behind the door.

The consequence is not a current breakage. No router test uses `MemoryFs` today (checked with `rg -ln 'MemoryFs|memoryFs' packages/naive/src/interfaces/tests/ packages/naive/src/router/`). What it forecloses is providing another `VentureFs` for the write path: `MemoryFs` in a test, or a host's own store in hosted mode, which is the exact service boundary the write path was converted for.

Fix (smaller, recommended): the router reads `governance/delegation.json` with `readJson` through `VentureFs` and passes it in `where`, so `reachCheck` stays pure and the door stays synchronous. This composes with the `reachCheck` parameter fix above.

Fix (fuller): `RecordDecoder` returns `Effect.Effect<Admission, NaiveError, "naive/VentureFs">`, and `admitRecord`/`admitWrite` become Effects. This is honest about what a decoder may need but changes every registered decoder.

Size: medium for the smaller option; large for the fuller one.

### Fine as-is

`packages/naive/src/engine/kinds/permission.ts` (287 lines, new) is pure and correct: four statuses, seven events, a `within-ceiling` guard driven by the event payload, `fields.active.never_widens = [f("writes")]`, `storedIntents`, and `permissionAdmission`. This is what a node kind should look like.

`packages/naive/src/platform/access.ts:65-72` (`within`, `narrowWrites`): pure glob algebra.

`packages/naive/src/engine/generators/permission.ts`: pure record drafting.

Graph hygiene: adds `"schema:permission.schema.json#status": "permission"` to `graph-coverage.json` covered.

---

## #412 connection kind (open, `claude/connection-kind-1796607057`, base main, blocked)

### Findings

**`packages/naive/src/engine/agents/openshell-bridge.ts:444-455` — one statement with two failure regimes, and a comment that is only half true.**

```
const profileConnections = (dir: string): Effect.Effect<...> => Effect.gen(function* () {
  ...
  try { parsed = JSON.parse(yield* fs.readText(ventureFile(dir, `it/connections/${name}`))); } catch { continue; }
```

Verified in the vendored source: `fromIteratorUnsafe` in `repos/effect/packages/effect/src/internal/effect.ts` returns a failed yielded effect as the effect's failure and never calls `iter.throw()`. So the JavaScript `catch` sees only the synchronous `JSON.parse` throw; an `fs.readText` failure (IoError, NotFound) escapes as the Effect's failure and skips the `continue`. The comment ("A file that does not parse is left out") describes half the behaviour.

Fix: drop the `try` and read through `readJson`, which already produces `ParseError`:

```
const parsed = yield* readJson(ventureFile(dir, `it/connections/${name}`)).pipe(
  Effect.catchTag("ParseError", () => Effect.succeed(null)),
);
if (parsed === null) continue;
```

`Effect.option` is the alternative if both failures should be skipped, but then say so. Also convert the wrapper to `Effect.fnUntraced(function* (dir) { ... })`.

Size: small.

**`packages/naive/src/engine/harness-sandbox.ts:205-222` — a second, synchronous reader of `it/connections/*.json`, duplicating the one above.**

New `connectionsOf(dir)` reads the same folder with synchronous `node:fs` and carries the same comment. It is used only inside `openshellFor`, which is called only from this module's own `import.meta.url` CLI main (around line 262). So the duplication exists purely because `openshellFor` is synchronous.

Fix: one Effect reader, used by both. Put it beside `ProfileConnection` in `packages/naive/src/engine/runtime-providers.ts` so neither caller creates an engine-to-agents import, then run it at the CLI main with `ventureRuntime(dir)`.

Size: small to medium.

**`packages/naive/src/router/router.ts:699-700` — `JSON.parse` in a try/catch beside a sibling block that uses `readJson`.**

```
try { stored = JSON.parse(read.success.content) as unknown; } catch { return { ok: false, error: `${file} does not parse...` ... }; }
```

The `try` is legitimate here: there is no `yield*` inside it, so the catch does see the throw. The inconsistency is that the sibling block #410 added in the same function reads the stored record with `yield* readJson(...)`.

Fix: `Effect.try({ try: () => JSON.parse(read.success.content) as unknown, catch: (cause) => new ParseError({ path: file, cause }) })`, or route both reads through one helper so the function has one parse idiom.

Size: small.

### Fine as-is

`packages/naive/src/engine/kinds/connection.ts` (185 lines, new) and `packages/naive/src/engine/runtime-policy.ts`: pure. `runtime-policy.ts` imports only `runtime-providers.ts` and `platform/access.ts`, which is the right shape for policy derivation.

`packages/naive/src/engine/migrations/connection-states.ts:40-41`:

```
try { record = JSON.parse(...) } catch (e) { ctx.escalate(`${rel} does not parse (${(e as Error).message}); left as it is`); continue; }
```

Better than #414's migration and fine as-is: it escalates rather than swallowing, it writes through `ctx.write`, and it needs no `direct-writes.json` entry. If the migrations folder is ever converted, this is the shape to keep.

Graph hygiene: moves `schema:connection.schema.json#status` from exceptions to `"connection"`.

---

## #416 decision rights move (open, `claude/decision-rights-move-1796800000`, base `claude/permission-kind-1796700000`, mergeable_state dirty)

This PR moves toward purity and is mostly good. It is also in conflict with its base.

### Findings

**`packages/naive/src/engine/permissions.ts:152-160` — `matrixRights` makes a broken matrix indistinguishable from no matrix, which is fail-silent where the design is fail-closed.**

```
if (!existsSync(file)) return null;
try { const rows = (JSON.parse(readFileSync(file, "utf8")) as { rows?: unknown }).rows; ... } catch { return null; }
```

Both paths return `null`, so `rightsOf` reports `source: "none"` and the role silently holds no rights at all. A role losing every right because its matrix has a trailing comma is worse than a refusal.

Fix: separate the two. No matrix is `Effect.succeed(null)` via `Effect.catchTag("NotFound", ...)`; a broken matrix is the `ParseError` from `readJson`, or a `CannotRun`/`Refused` that the caller reports.

Size: small.

**`packages/naive/src/engine/permissions.ts:48` — `new URL(...).pathname` used as a file path.**

```
const naiveRoot = new URL("../../../..", import.meta.url).pathname;
```

Not Windows-safe and not percent-decoded, so a checkout under a path with a space or a non-ASCII character breaks.

Fix: `fileURLToPath(new URL("../../../..", import.meta.url))`, or reuse `SRC` from `packages/naive/src/core/scripts.ts:9`, which is already `fileURLToPath(new URL("..", import.meta.url))`.

Size: tiny.

Mitigating: this copies the pre-existing form at `venture-paths.ts:65`, so the same fix applies there.

### Fine as-is

`packages/naive/src/engine/kinds/permission.ts:206-244` (`rights`, `stamp`, `authority`, `rightsAdded`, `sameRights`) and `:330-333`: pure.

`packages/naive/src/engine/permissions.ts` `matrixRight`, `RightCeiling`, `rightErrors`: pure, and `RightCeiling` is the parameter-passing shape that #410's `reachCheck` should adopt.

`packages/naive/src/checks/check-functions.ts:258-270` builds a `RightCeiling` with the delegation passed in. This is the right boundary.

`packages/naive/src/engine/agents/brief.ts:126,161` — `rights: rightsOf(dir, s.role)` adds disk reads to brief building. Fine by module convention: `brief.ts` is pre-existing plain synchronous `node:fs` with try/catch, for instance `phaseOf` around lines 103-106 doing `try { JSON.parse(readFileSync(join(dir, "venture.json"), "utf8")) } catch { return "discovery" }`.

Worth noting separately, not as a #416 finding: that same `phaseOf` uses `join(dir, "venture.json")` rather than `ventureFile`, so it does not see a hidden venture. Pre-existing, and part of #414's known debt.

Graph hygiene: no new stateful field. The `function-decisions.schema.json` and `permission.schema.json` changes are descriptions and a `decision_rights` semantic.

---

## #420 role tooling (open, `claude/role-tooling-1796617275`, base `claude/decision-rights-move-1796800000`, mergeable_state clean relative to that dirty base)

Scope correction first, because a naive `git diff 416...420` over-attributes. These files are byte-identical to main (verified by comparing blob hashes with `git rev-parse origin/main:<file>`): `engine/loop.ts`, `engine/staffing.ts`, `functions/marketing-and-sales/marketing/copy.ts`, `.../publish-build.ts`, and `docs/design/models/*.tla`. They are main's own work (#403, #404, #405) arriving through a merge of main into this branch, while #416's branch lacks them. They are not audited here.

Also: this branch's `packages/naive/src/engine/workflow-run.ts` predates main's #415 and removes its fix ("Evidence first on resume", `readResult`/`settle`). Merging without a rebase would revert #415. The PR's own code also re-contains #412's connection kind.

### Findings

**`packages/naive/src/engine/role-tools.ts:41` — `node:fs` imported into a new 294-line engine module.**

```
import { existsSync, readFileSync, readdirSync } from "node:fs";
```

Same case as #410's `permissions.ts`: new engine code, no existing synchronous module to be consistent with. Fix: `VentureFs` and `readJson`.

Size: small to medium.

**`packages/naive/src/engine/role-tools.ts:173-187 (throw site 181) — a third reader of `it/connections/*.json`, with a third result shape.**

```
try { parsed = JSON.parse(readFileSync(join(folder, name), "utf8")); } catch { continue; }
```

`readConnections` returns `ConnectionFacts`, beside #412's `ProfileConnection` in `openshell-bridge.ts` and the synchronous `connectionsOf` in `harness-sandbox.ts`. Three readers of one folder with three shapes and the same swallowing comment.

Fix: one Effect reader in `engine/runtime-providers.ts`, with one type derived from `connection.schema.json` (the AGENTS.md rule: a record's type comes from its JSON Schema, never typed by hand). Each caller projects what it needs from that.

Size: medium across the three call sites.

**`packages/naive/src/engine/role-tools.ts:127-135` — `functionClusters` swallows a broken `function.json`.**

```
try { ... } catch { return []; }
```

An empty cluster list is reported where a malformed shipped manifest is the cause.

Fix: `readJson` plus `Effect.catchTag("NotFound", () => Effect.succeed([]))`, letting `ParseError` out.

Size: small.

**`packages/naive/src/engine/role-tools.ts:52,64` — module-load `JSON.parse(readFileSync(...))` kills any importing CLI on a malformed shipped file.**

```
const catalog = JSON.parse(readFileSync(CLUSTERS, "utf8")) as {...};
const rubric = JSON.parse(readFileSync(RUBRIC, "utf8")) as {...};
```

A throw at import time takes down every CLI that imports the module, with a stack trace rather than a message.

Mitigating: verbatim precedent at `packages/naive/src/engine/runtime-providers.ts:14,18-19`, which reads the same CLUSTERS file. So the sharper point is that this is a duplicate module-level read of one shipped catalog: collapse it to one reader.

Size: tiny to collapse the duplicate; small to make either lazy.

**`packages/naive/src/engine/role-tools.ts:48` — the same `new URL(...).pathname` naiveRoot as #416.**

Fix: `fileURLToPath`, or `SRC` from `core/scripts.ts:9`.

Size: tiny.

**`packages/naive/src/checks/check-connections.ts:208-216` — hidden synchronous file system inside an Effect program.**

`toolGapsIn` is an Effect over `VentureFs` that calls the synchronous `readConnections(v)` and `toolingOf(v, role)`. Same seam as #410's door: the program declares the service and then reaches around it.

Fix: make `readConnections` and `toolingOf` Effects, per the items above.

Size: medium.

**`packages/naive/src/checks/check-connections.ts:180,187,208,219` — four `=> Effect.gen` wrappers (`jsonFiles`, `rolesActingIn`, `toolGapsIn`, `walk`).**

Fix: `Effect.fnUntraced(function* (...) { ... })`, or `Effect.fn("toolGapsIn")` where a trace span is wanted. See the cross-PR note on how much weight to give this.

Size: tiny each.

**`packages/naive/src/checks/check-connections.ts:209,220,224` — `Effect.orElseSucceed` swallows IoError along with NotFound.**

```
Effect.orElseSucceed((): unknown => null)
Effect.orElseSucceed((): string[] => [])
```

So a `venture.json` that fails to read for any reason reports as "no departments", and the check passes.

Fix: `Effect.catchTag("NotFound", () => Effect.succeed(null))`, per `core/effect/config.ts:31`, or `Effect.catchTags({ NotFound: ..., ParseError: ... })` per `core/blobs.ts:93`.

Size: tiny.

**`packages/naive/src/checks/check-connections.ts:~219-222 and ~208` — new code hardcodes `join(d, "venture.json")` and `join(v, "venture.json")`.**

`walk` and `toolGapsIn` reintroduce the exact path #414 replaced with `isVentureDir` and `ventureFile`, so this checker does not see a hidden business.

Fix: `isVentureDir(d)` and `ventureFile(v, "venture.json")` from `core/venture-paths.ts`.

Size: tiny.

### Fine as-is

`packages/naive/src/checks/check-roles.ts:171-190` `toolProblems`: takes the id sets as parameters, so it is pure.

`packages/naive/src/engine/agents/brief.ts:145-154` `briefTools`: synchronous, matching `brief.ts`'s existing style.

`role.schema.json` `tools` and `$defs.tool`, `permission.schema.json` `tooling.connections`: no status field added.

Graph hygiene: adds `graph:role`, `schema:role.schema.json#status`, `schema:connection.schema.json#status` and `schema:permission.schema.json#status` to covered.

---

## #417 visible folder renderer (open, `claude/visible-folders-1796700000`, base main, blocked)

`packages/naive/src/interfaces/folders.ts` (376 lines, new) is the best Effect code in the set. It imports `Effect`, `readJson`, `VentureFs`, `runMain`, `Refused` and `entriesEffect`; it writes through `fs.writeText` and `fs.remove`; its pure half (`functionFolder`, `documentPage`, `decisionFunction`, `decisionName`, `decisionPage`, `recordPage`, `planFolders`) is genuinely pure; `renderFolders` writes the marker before any page "so a run that stops halfway still knows its own files", which is idempotent in the sense the repository asks for; and the module adds its `direct-writes.json` entry. The CLI changes also repair part of #414's debt, replacing `existsSync(join(d, "venture.json"))` with `isVentureDir(d)` and `join(dir, "venture.json")` with `ventureFile(...)` in `cli/naive.ts` and `cli/find-venture.ts`.

### Findings

**`packages/naive/src/interfaces/folders.ts:219,228,264,283,294` — five `=> Effect.gen` wrappers (`lastRun`, `readFolders`, `readSection`, `writeMarker`, `renderFolders`).**

Here the fix has a concrete payoff rather than being cosmetic: `naiveTracer(dir)` writes EE-121 spans only from named `Effect.fn` spans, so `Effect.fn("renderFolders")` gives the render a trace line in `<venture>/traces/<session>.jsonl`. Use `Effect.fnUntraced` for the small helpers and `Effect.fn("renderFolders")` for the top-level program.

Size: tiny each.

**`packages/naive/src/interfaces/folders.ts:221,244,247,255,270,276,323 — six or seven `Effect.orElseSucceed` sites swallow IoError.**

```
Effect.orElseSucceed(readJson(...), () => null)
Effect.orElseSucceed(fs.readText(file), () => null)
```

An I/O failure renders as a hole in the page rather than failing the run, so the operator sees a wrong page instead of an error.

Fix: `Effect.catchTag("NotFound", () => Effect.succeed(null))` where only absence is expected, or `Effect.catchTags({ NotFound: ..., ParseError: ... })` per `core/blobs.ts:93` where a malformed record should also render as a hole. Let IoError out.

Size: small.

**`packages/naive/src/interfaces/folders.ts:~244` — `Effect.try` with no `catch` mapper.**

```
Effect.orElseSucceed(Effect.try(() => decisionFiles(dir)), () => [] as string[])
```

`Effect.try` without a `catch` yields an untagged failure. It is immediately swallowed here, so nothing leaks, but the pattern is one copy away from an untagged error in a channel typed for Naive errors.

Fix: `Effect.try({ try: () => decisionFiles(dir), catch: (cause) => new IoError({ path: dir, cause }) })`.

Size: tiny.

**`packages/naive/src/interfaces/folders.ts:296` — `layoutOf(dir)` does synchronous file system work inside the Effect.**

The recurring `venture-paths` item from #414. Noted here as a call site, not a separate fix.

Size: covered by the #414 item.

### Fine as-is

`packages/naive/src/interfaces/cli/naive.ts:346,374,437,583` — `JSON.parse(readFileSync(ventureFile(dir, "venture.json"), "utf8"))`. Pre-existing lines where only `join` became `ventureFile`, in a CLI entry point.

The whole pure half of `folders.ts`, the marker-first write order, and the `direct-writes.json` entry.

Graph hygiene: no new status field; the renderer is derived output.

---

## #419 read-back (open, `claude/folder-readback-1796706000`, base `claude/visible-folders-1796700000`, mergeable_state dirty)

### Findings

**`packages/naive/src/interfaces/folders-read.ts:121,124` — `runPromise` inside an exported library function, not at an entry point.**

```
export async function readPagesBack(dir: string, ...) {
  const found = plan ?? (await runPromise(planPageEdits(dir)));
  ...
  const wrote = (await runPromise(renderFolders(dir))).wrote;
```

Two consequences, both from `packages/naive/src/core/effect/run.ts`, where the process runtime is pinned: `const runtime = (): VentureRuntime => built ??= ventureRuntime(".", { tracer: Tracer.nativeTracer })`, with the comment "these callers pass absolute paths, so '.' is no venture to write spans to". So the render runs with the native tracer and writes no EE-121 spans for the business, and no host-provided `VentureFs` can reach it.

Fix: make `readPagesBack` one Effect and move the run to the main.

```
export const readPagesBack = Effect.fnUntraced(function* (dir: string, opts) {
  const found = plan ?? (yield* planPageEdits(dir));
  ...
  const { wrote } = yield* renderFolders(dir);
});
```

Wrap the promise-returning `readNotesBack` with `Effect.tryPromise({ try: ..., catch: (cause) => new IoError({ path: dir, cause }) })`. At the `import.meta.url` main, build `ventureRuntime(dir)` and dispose it, as `packages/naive/src/engine/venture-program.ts:39-56` `runProgramValue` does:

```
const rt = ventureRuntime(dir, overrides);
try { ... } finally { await rt.dispose(); }
```

Size: medium.

**`packages/naive/src/interfaces/folders-read.ts:75,78` — `planPageEdits` is a `=> Effect.gen` wrapper, and `layoutOf(dir)` does synchronous file system work inside it.**

Fix: `Effect.fn("planPageEdits")` (it is a top-level program, so the span is worth having); the `layoutOf` point is #414's.

Size: tiny.

**`packages/naive/src/interfaces/folders-read.ts:~146` — `const plan = await runMain(planPageEdits(dir));` at the main.**

Correct placement, but still on the `.`-pinned process runtime, so no venture trace. Same fix as the first item: `ventureRuntime(dir)` at the main.

Size: covered above.

**`packages/naive/src/interfaces/harness/obsidian-read.ts:~224,~230` — a shared reader with no existence check, now used by two surfaces.**

`readerFor` and `located` are now exported and shared. `body` is:

```
const t = readFileSync(ventureFile(dir, f), "utf8");
if (f.endsWith(".md")) return t;
try { return JSON.parse(t); } catch { return null; }
```

No `existsSync`, so a file deleted between the `logicalFiles` walk and the read throws an uncaught Error out of a reader two surfaces now depend on. The `JSON.parse` is also undecoded.

Mitigating: the `readFileSync` and try/catch are pre-existing; this PR changed the path to `ventureFile` and generalised it to `logicalFiles`, which correctly makes it layout-aware.

Fix: now that it has two callers, convert it: `readJson` for the JSON branch and `fs.readText` for the Markdown branch, with `Effect.catchTag("NotFound", () => Effect.succeed(null))`.

Size: small.

### Fine as-is

`packages/naive/src/engine/documents.ts` `markers?: boolean | "sections"` and `unmarked`: pure rendering options.

The read-back's comparison logic (comparing each marked section against what the records render now, refusing a row added or removed, a list gathered from several records, and two notes that set one field differently): pure, and the refusals are the right conservatism.

Graph hygiene: no new status field.

---

## #421 rules install (open, `claude/folder-rules-1796703000`, base `claude/visible-folders-1796700000`, mergeable_state dirty)

`packages/naive/src/interfaces/rules.ts` (367 lines, new) is good Effect code: `VentureFs`, `readJson`, `Refused`, sha-based keep and remove, a marker, and a `direct-writes.json` entry. `rootRules` and `rulesFor` are pure.

### Findings

**`packages/naive/src/interfaces/rules.ts:85` — try/catch as a lookup, forced by #411.**

```
const agentOf = (fn: string) => { try { return functionAgent(fn); } catch { return null; } };
```

This is the downstream cost of `function-spec.ts:147-149`. Fix the source signature to return `Role | null`, and this line becomes `const agentOf = (fn: string) => functionAgent(fn) ?? null;` or disappears.

Size: tiny here; small at the source (#411).

**`packages/naive/src/interfaces/rules.ts:262,272,306` — three `=> Effect.gen` wrappers (`lastInstall`, `readRules`, `installRules`).**

As in #417, `Effect.fn("installRules")` earns a trace span here.

Size: tiny each.

**`packages/naive/src/interfaces/rules.ts:265,~314,~330` — three `Effect.orElseSucceed(..., () => null)` sites swallowing IoError.**

Fix: `Effect.catchTag("NotFound", ...)`.

Size: tiny.

**`packages/naive/src/interfaces/cli/naive.ts:535` — `runPromise` at an entry point on the `.`-pinned process runtime.**

```
for (const line of rulesReport(await runPromise(installRules(dir)))) console.log(line);
```

The location is acceptable (a CLI main), but the pinned runtime means no venture trace for the install.

Fix: build `ventureRuntime(dir)` for this command and dispose it, per `venture-program.ts:41`.

Size: small.

**`packages/naive/src/engine/init-venture.ts` — a layer B to layer C inversion dodged by spawning a process, and an unchecked spawn failure.**

```
if (layout === "hidden") {
  const r = spawnSync("node", [join(here, "../interfaces/rules.ts"), dir], { encoding: "utf8" });
  if (r.status !== 0) { console.error((r.stderr || r.stdout).trim()); process.exit(1); }
  ...
}
```

Two points. The `Refused` the rules installer produces degrades to a string across the process boundary, so the caller cannot catch a tag. And `r.error` is not checked, so a spawn failure (node not found, ENOENT on the path) leaves `status` null and the guard passes, silently skipping the install.

Fix (small, do this): `if (r.error || r.status !== 0)`.

Fix (larger, optional): the lower layer offers a hook or port and the harness registers with it, which is the documented way to fix a wrong-way import in AGENTS.md and the `registerHook` precedent in `packages/naive/src/core/runtime.ts`. `scripts/layer-rules.json` should not gain an entry for this.

Size: tiny for the `r.error` check; medium for the hook.

### Fine as-is

`packages/create-venture/index.mjs` changes: plain `node:fs` in a pre-existing `.mjs` scaffolder CLI. AGENTS.md is explicit that existing `.mjs` is converted unit by unit, not inside unrelated PRs.

`rules.ts:~297` `Effect.sync(() => protectedPlaces([...placesOf(dir), ...paths]))`: at least declares its synchronous file system work, which is better than calling it bare inside a `gen`.

`rootRules`, `rulesFor`, the sha-based keep and remove, the marker and the `direct-writes.json` entry.

Graph hygiene: no new status field.

---

## #422 hidden starter (open, `claude/hidden-starter-1796900000`, base `claude/folder-rules-1796703000`, mergeable_state clean)

### Nothing to fix

This is the cleanest PR in the set.

`packages/naive/src/core/venture-paths.ts` `ventureIgnore(layout)` (new): a pure string builder, and the `VISIBLE` set extension is data.

`packages/naive/src/engine/init-venture.ts` `firstFiles` loop writing `BUSINESS` and `.naive/.gitignore`: plain writes in the init script, which already carries a `direct-writes.json` entry (count raised to 8 in #414).

`packages/create-venture/index.mjs`: an entry-point scaffolder; the `layout === "hidden"` guards around `programs`, `.vscode/settings.json` and the router import are sensible.

Graph hygiene: no new stateful thing, so no `graph-coverage.json` change is owed.

---

## Cross-PR notes

**`Effect.fn` versus `(..) => Effect.gen`: a documentation and code disagreement, reported rather than flagged as a defect.**

The brief and `repos/effect/LLMS.md` lines 15-18 both say to avoid functions that only wrap and return `Effect.gen`, and to prefer `Effect.fn("name")` when tracing is useful and `Effect.fnUntraced` otherwise. The repository is 73 files of `=> Effect.gen` wrappers to 13 files using `Effect.fn` or `fnUntraced` (the router write path, the tracer, `workflow-run.ts`). Per the global rule in CLAUDE.md ("when a repository's documentation and its existing code disagree, follow the conventions used in the existing code, and point out each inconsistency"), I count the new wrappers as a tiny mechanical fix, not a defect class, and name the two places where the conversion buys something real: `interfaces/folders.ts:294` `renderFolders` and `interfaces/rules.ts:306` `installRules`, because `naiveTracer(dir)` writes EE-121 spans only from named `Effect.fn` spans, so the two new write-performing programs currently produce no trace. Either convert the new wrappers, or amend AGENTS.md to say bare `Effect.gen` wrappers are the house style and `Effect.fn` is for programs that want a span.

**No node kind decodes its event payload.**

Every new kind (`document.ts`, `role.ts`, `permission.ts`, `connection.ts`) defines the same stub:

```
const asIs = <P,>(): ((_raw: unknown) => Parsed<P>) => (raw) => ({ ok: true, value: raw as P });
```

with the comment "nothing parses one yet". This is consistent across the set and the `EventSpec.parse` hook exists for real decoding, so it is one note rather than four findings. `repos/effect/LLMS.md` is explicit that validation and domain modelling in Effect go through `Schema`, and the payloads are the natural first use: `Schema.decodeUnknown` in each kind's `parse` would make `fields.never_widens` enforcement rest on decoded data rather than a cast.

**`JSON.parse` to an implicit `any`, with no gate that catches it.**

`JSON.parse` returns `any`, so `const v = JSON.parse(readFileSync(...))` (`migrations/hidden-layout.ts:83`) lets `v.layout = "hidden"` and `v.functions = {}` typecheck against nothing. `tsconfig.strict.json` does not catch this, and `eslint.config.mjs:40` enables only `@typescript-eslint/no-unused-vars` with no type-checked rules, so `no-unsafe-assignment` and `no-unsafe-member-access` never run. The structural fix, matching AGENTS.md's "No `any` in new code. Use `unknown` and narrow it", is either to route every record read through `readJson` (which returns `unknown`) or to enable the type-checked unsafe-assignment rules. Size: medium, because it will light up existing code.

**Three readers of `it/connections/*.json`, three shapes.**

`engine/agents/openshell-bridge.ts:444` (`ProfileConnection`, Effect, swallows a parse failure in a try), `engine/harness-sandbox.ts:205` (synchronous, same comment, exists only because `openshellFor` is synchronous) and `engine/role-tools.ts:173` (`ConnectionFacts`, synchronous, swallows with `continue`). One Effect reader in `engine/runtime-providers.ts` with one schema-derived type, and three projections, removes all three findings at once. Size: medium.

**The process runtime is pinned to `.`, so a venture command's Effect run writes no venture trace.**

`packages/naive/src/core/effect/run.ts` builds the process runtime once as `ventureRuntime(".", { tracer: Tracer.nativeTracer })`, with the comment "these callers pass absolute paths, so '.' is no venture to write spans to". Every new `runPromise`/`runMain` in #419 and #421 inherits that, so even correctly-placed entry-point runs produce no EE-121 spans and cannot be given a host's `VentureFs`. The in-repo fix is already written: `packages/naive/src/engine/venture-program.ts:39-56` `runProgramValue` builds `ventureRuntime(dir, overrides)` and disposes it in a `finally`. New CLI commands that know their venture directory should use it. Size: small per command.

**Merge and rebase state, as of this audit.**

`#410` blocked, `#412` blocked, `#416` dirty (conflicts with its base), `#420` clean relative to a dirty base, `#417` blocked, `#419` dirty, `#421` dirty, `#422` clean. The open stack sits behind a main that has moved by nine commits. One concrete hazard: `#420`'s `packages/naive/src/engine/workflow-run.ts` predates main's #415 and would revert its "Evidence first on resume" fix (`readResult`/`settle`) if merged without a rebase.

**The hidden-layout call-site debt moves in both directions.**

#414 shipped a layout that, by its own PR body, "166 files" do not see. #417 repairs several call sites with `isVentureDir` and `ventureFile` in `cli/naive.ts` and `cli/find-venture.ts`. #420's new `check-connections.ts` code reintroduces a hardcoded `join(d, "venture.json")` in `walk` and `toolGapsIn`, and #416's `brief.ts` path through the pre-existing `phaseOf` keeps one. A lint that fails on a new `join(<dir>, "venture.json")` outside `core/venture-paths.ts` would stop the regression; the repository already has the precedent shape in `packages/naive/src/platform/check-record-paths.ts`, which fails when code builds a record path from a folder name. Size: small for the check, and it prevents the class.
