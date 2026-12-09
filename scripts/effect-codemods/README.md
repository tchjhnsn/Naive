# The Effect codemods

Five codemods that move a unit of Naive onto Effect (EE-125), and one driver that runs them over a unit and lowers
the ratchet in the same change. They are repository tooling: `scripts/` is not shipped in the package, and
`scripts/layers.json` leaves it out of the layer and stack rules.

They exist because the foundation check (`packages/naive/src/checks/check-effect-foundation.ts`) counts about three
thousand places that are not Effect yet, and a person moving them one at a time is the slow path. Its header says
what to write instead of each pattern; these codemods write it.

```
node scripts/effect-codemods/run.ts --unit packages/naive/src/terms
node scripts/effect-codemods/run.ts --unit packages/naive/src/roles --pattern fs-sync --dry-run
node scripts/effect-codemods/run.ts --unit packages/naive/src/terms --unit packages/naive/src/checks/check-nouns.ts
node scripts/effect-codemods/run.ts --list
```

| Flag | What it does |
|---|---|
| `--unit <path>` | A folder or one file. Give it again to add the one caller outside a unit that blocks it. |
| `--pattern <id>` | Run one codemod: `fs-sync`, `console`, `throw-error`, `async-fn`, `run-effect`. |
| `--dry-run` | Say what would change and write nothing. |
| `--entry-points` | Let `console` rewrite an entry point too. Off by default, because printing is an entry point's job. |
| `--list` | Print each codemod and what it says it does. |

## What each one writes

| Codemod | Before | After |
|---|---|---|
| `fs-sync` | `readFileSync(p, "utf8")` | `yield* fs.readText(p)`, in a function that is now an `Effect.fnUntraced` |
| `console` | `console.log(x)` / `console.warn(x)` | `yield* out(x)` (stdout) / `yield* Effect.logWarning(x)` (stderr) |
| `throw-error` | `throw new Error(m)` | `return yield* new CannotRun({ message: m })`, or `Refused` when the message refuses |
| `async-fn` | `async function f() { await g(); }` | `Effect.fnUntraced(function* () { yield* g(); })` |
| `run-effect` | `runSync(e)` in the middle of a program | `yield* e`, or the run is listed with the caller chain that would have to move |

`console` keeps the two channels a command already prints on, so no output changes: what the person asked for stays
a `Console` write on stdout, and a warning or a failure stays a log line on stderr. `packages/naive/src/core/effect/print.ts`
holds `out`, `err` and `NaiveLogger`, a logger layer that prints a log line as its message alone, so
`console.warn("x")` and `Effect.logWarning("x")` put the same bytes on stderr. `VentureLayer` carries it.

## How a unit moves

The walk is the point. A file read is not moved one call at a time: the function it sits in becomes an Effect, and
so does every caller, across the files of the unit, up to an edge that runs the Effect rather than becoming one.

```mermaid
flowchart TD
  A["read the unit, and every caller in the repository"] --> B["find each pattern"]
  B --> C{"can this call move?"}
  C -- no --> R["refuse the file, name the reason, change nothing"]
  C -- yes --> D["seed its function"]
  D --> E["closure inside the file: every caller becomes an Effect too"]
  E --> F["fixpoint across the unit: an exported function one file converts seeds its callers in the others"]
  F --> G{"who calls it?"}
  G -- "a file outside the unit" --> R
  G -- "a test, anywhere" --> T["wrap the call: runSync(f(...))"]
  G -- "the module's own command line" --> M["await runMain(Effect.gen(function* () { ... }))"]
  G -- "a function in the unit" --> N["Effect.fnUntraced with Effect.fn.Return&lt;A, E, R&gt;"]
  T --> H{"did any file refuse?"}
  M --> H
  N --> H
  H -- yes --> K["hold back every file whose Effects that file calls, and say which file forced it"]
  H -- no --> W["write the files, then lower effect-foundation.json"]
  K --> W
```

Three rules make that safe.

**A refusal is per file, and it is total.** A codemod that cannot handle one call in a file leaves the whole file
byte for byte as it was and prints the reason with its line. Half a file is worse than none.

**A refusal spreads to whoever depends on it.** If file B refuses and B calls a function file A would turn into an
Effect, A is held back too, because converting A alone would leave B calling an Effect it never yields. The refusal
names the file that forced the hold and its reason.

**A test is an edge.** The ratchet does not read a test, so no codemod rewrites one except `fs-sync`, and then only
to keep it running: a call to a converted function becomes `runSync(f(...))`, which is the edge adapter `run.ts`
already offers. A test inside an Effect generator yields instead. A test's own `node:fs` calls are left alone.

Each codemod is idempotent: running it on its own output changes nothing. `codemods-test.ts` checks that for every
fixture, and the fixtures are `.txt` so the deliberately unconverted input is not type-checked by the repository's
type gate.

## What they refuse, and what a person does first

A refusal is information, not a failure. These are the ones worth knowing.

| Refusal | What a person does |
|---|---|
| `it sits in a nested function or a callback, which cannot yield for its caller` | Hoist the read out of the callback into a `for` loop in the function body, then run it again. |
| `N file(s) outside the unit call it` | Widen the unit with another `--unit`, naming that file, or stop. |
| `its name is used as a value, and the value is an Effect now` | Call it instead of passing it, or stop. |
| `its entries leave the chain, so a Dirent method could be called on them` | `VentureFs.listEntries` gives `{ name, isDirectory }` and not a `Dirent`. Read it where it is built. |
| `<f> is already an Effect, and this codemod does not add const fs = yield* VentureFs to one` | Add that line by hand and run it again. |
| `it already declares <name>, which the import would shadow` | Rename the local binding. |
| `only readFileSync(p) and readFileSync(p, "utf8") map onto VentureFs` | Say which of `readText` and `readBytes` is meant. |

Two notes it always prints, because the meaning changes a little and a reviewer has to agree: `readdirSync` becomes
a list that sorts and gives nothing for a folder that is not there, where `node:fs` throws; and `rmSync` becomes a
remove that is always recursive and never complains about a path that is gone.

## The files

| File | Holds |
|---|---|
| `ast.ts` | The shared, pure half: parsing, byte-offset edits, the named functions of a module, imports, `isTest` |
| `to-effect.ts` | One function becomes an `Effect.fnUntraced` in one place, and `widenErrors` for a declared error set |
| `fs-sync.ts`, `console.ts`, `throw-error.ts`, `async-fn.ts`, `run-effect.ts` | One codemod each |
| `run.ts` | The driver: the unit, the order, `OWNED_ELSEWHERE`, and lowering the ratchet |
| `fixtures/` | One `.input.txt` and `.expected.txt` per case; `--write` records a new expectation |
| `codemods-test.ts` | `node scripts/effect-codemods/codemods-test.ts` |

The codemods run in the order a conversion needs, and each reads what the one before wrote: `async-fn` first,
because a function that is both async and reads a file has to stop being async before it can yield; then `fs-sync`,
which is what makes most functions Effects; then `run-effect`; then `throw-error` and `console`, which both need a
function that is already an Effect to yield from.

`OWNED_ELSEWHERE` in `run.ts` names files another thread owns while the debt program runs. The driver never writes
one, whatever unit it is pointed at. Drop a line once that thread's change has landed.

## Not built

- The codemods do not add `const fs = yield* VentureFs` to a function that is already an Effect, so an `fs` call
  inside one is refused rather than rewritten.
- `run-effect` lifts a run only when its caller is already an Effect. Otherwise it lists the run with the chain of
  callers that would have to move, and a person moves them.
- `async-fn` does not read types, so it decides whether an awaited call gives an Effect from its shape: a call on
  `Effect`, a name ending in `Effect`, or a function the same run converted. Anything else is wrapped with
  `Effect.tryPromise`.
- Nothing widens the error set of a function in another file: a tag a codemod adds is carried to that file's own
  callers and no further.
