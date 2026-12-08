# create-venture

Up: [packages](../README.md)

## What this is

The first write into a new box. The generator creates the root object, the business, with its `venture.json`, its functions, its governance defaults and the template records, so that every node added later hangs off something that already exists.

The generator for Naive (EE-118 step 2): `npx create-venture my-venture` makes a workspace and a first venture on it, as `create-next-app` does for Next.js. It runs Naive's `init-venture.ts`, so a venture it makes passes the same checks. The workspace's AGENTS.md and the venture's both open with the rule that existing code wins over stale docs (EE-225, `packages/naive/src/core/code-over-docs.ts`), and `test.ts` checks it. It writes `venture.json` `mode` `run` (EE-193). `--observed` writes `observed`. `--mode observed` or `--mode run` is the explicit form and is passed through to `init-venture.ts`. `naive new` runs this generator. The field is not `people.json` mode (solo or team) and not the loop mode.

Run from a clone of Naive, the venture's `package.json` pins `naive-framework` to the clone's repository at its commit (`git+https://github.com/tchjhnsn/naive.git#<sha>`), as everything-ecosystem pins it (EE-119), and installs from the clone; a clone with no commit keeps a `file:` path. `naive upgrade --framework` moves a git pin to the commit of the Naive running it. The venture's `package.json` also carries the framework's Node floor in `engines.node` (Node 22.19 or later, EE-158), and `effect` in `dependencies` at the framework's exact peer version, so the venture and Naive share one copy of Effect (EE-161). It also writes `src/naive/hello.ts`, an example program `naive run src/naive/hello.ts` runs on the venture runtime, and `src/naive/done/venture-named.ts`, an example done-criterion a handoff names with `runs: "effect"`. On the hidden layout it writes neither, for the reason in the next paragraph. Without `--name` the founder is "Founder" until named: a git identity is not a person's name. `--name` is the subject written into `people/`. The provenance agent is the process (`MENTURA_ACTOR`, `MENTURA_ACTOR_ID`, `MENTURA_MODEL`, `MENTURA_SESSION`, `MENTURA_HARNESS`), so that name is not copied into the agent id. `--by` names a person only when the process is a person and `MENTURA_ACTOR_ID` is unset. An agent ignores `--by`. With `MENTURA_ACTOR` unset the kind is unverified. `--help` prints usage and writes nothing. An unknown flag, including a leftover `--modeled`, is refused by name and writes nothing. On an observed venture `joined` is null unless `--joined` and `--joined-source` are both set, and the workspace owner is the writing person or null, never the named subject. `--observed`, or `--mode observed`, leaves function owners null, writes `people.json` `mode` null, and scaffolds decisions with `decision_maker` null. The founding question does not address the founder as you. Without `--observed`, ownership stays solo and no `decision_maker` is added. A framework decision whose question the founder already answered at create-venture is decided then, as the founder's own answer through `approve` in [`packages/naive/src/engine/decisions.ts`](../naive/src/engine/README.md), so no one is asked twice: "solo or team" decides the team question `founding-team` (Solo, or Cofounders on a team), and the provenance log names the founder as the one who approved it.

`--layout hidden` makes the business folder (docs/design/PLUGIN_SETUP_AND_BUSINESS_FOLDER_2026-12-06.md section 4, build plan row L3), where the whole store is under `.naive/` and the top of the folder holds only what a person reads: one folder per function in plain words, each with the rules its agents follow, `AGENTS.md`, and the hidden dot folders. So on that layout the generator writes no `src/` and no `.vscode/settings.json`. The example programs are left out because the folder a person opens there is the business and `src/` is the first thing Torian named as machinery a person should not have to see; `naive run <file>` still runs any program the business keeps, and `codebase/` and `repo/` are where this layout keeps code. The editor settings are left out because their only use is helping somebody hand-edit a record file, and the same setup denies exactly that: the rules installer writes `Edit(/.naive/**)` into Claude Code's deny list and `.naive/` into its sandbox's `denyWrite` (section 5.2 rule 2, [`packages/naive/src/interfaces/rules.ts`](../naive/src/interfaces/README.md)).

`package.json` and the install stay at the top on that layout, because npm and npx read a project's manifest and its installed bins only at the project's root, and `.mcp.json` runs the store's one door as `npx naive mcp` with the business folder as its working directory, so `./node_modules/.bin/naive` is what makes that door work. `.gitignore` stays at the top too, because git reads one only there and in the folders below it; its body comes from `ventureIgnore(layout)` ([`packages/naive/src/core/venture-paths.ts`](../naive/src/core/README.md)) and on this layout it does not ignore `.naive/`, since there the store is the business and git never descends into an excluded directory. `init-venture.ts` writes `.naive/.gitignore` to keep the store's internals out instead.

Not built: `naive upgrade --layout hidden` does not rewrite a venture's own `.gitignore`, so a venture that already ignored `.naive/` keeps its records out of git after the move, and its `src/naive/` example programs and `.vscode/settings.json` stay where they were.

Installed under `node_modules`, where Node does not strip types, it runs the framework's compiled copy (`dist/` in the installed `naive-framework`, EE-159); from a clone it runs the clone's source.

## Where things are

| Path | Holds |
|---|---|
| [`index.mjs`](./index.mjs) | The generator. |
| [`test.ts`](./test.ts) | Its tests. |
| [`package.json`](./package.json) | The package, with its `create-venture` bin. |

`--describe "<words>"` asks Naive's one judge seam (EE-252) to pick the type: `NAIVE_JUDGE_CMD`, or the host's judge hook when hosted. Typing the words is the founder's consent to send them. With no judge it says so and the founder picks from the list.

## Run and test

- `node packages/create-venture/test.ts` tests the generator; `node test.ts` runs it. The registry test packs the framework, create-venture and the framework's runtime and peer dependencies (`effect`) from this checkout and installs them offline, then runs the installed create-venture and `naive check` with type stripping off (`--no-experimental-strip-types`), so both run compiled JavaScript.

Its `naive dev` test expects every record to be checked as it is saved, because the check runs in process through `validateFile` in [`packages/naive/src/records/validate.ts`](../naive/src/records/README.md) and needs no Python.

## Runtime view

How `naive new` starts a business without the plugin, from the command to the workspace. Everything runs on the laptop. `naive new` (`packages/naive/src/interfaces/cli/naive.ts`) runs `index.mjs`, which asks its questions in one process and runs `packages/naive/src/engine/init-venture.ts` as a child process for the scaffold, then writes `venture.json`'s owners, `people/`, `package.json`, the example programs and `.vscode/settings.json`, then installs, then starts git, then adds the venture to the workspace (`packages/naive/src/engine/workspace.ts`). No router runs here: init writes records with `writeRecord`, which checks each against its schema and logs it in `provenance.jsonl`, and create-venture logs its own writes with `record`.

### State model checked first

`docs/design/models/start/Start.tla` models two runs that may name one folder. The folder is absent, empty, someone's own files, partial (a run wrote some of it) or ready. Each run checks the folder, writes, and finishes or fails, and a person may run it again after it ended. TLC checked three rules the code promises: a folder with someone's own files is never written into (`NeverWritesTheirs`), two runs never write into one folder (`OneRunPerFolder`), and when no run is writing the folder is never half a business (`NoHalfBusiness`).

On the code as it was, TLC broke two of them. `Start.cfg` breaks `NoHalfBusiness` in 4 states:

1. A run finds the folder absent and passes the "absent or empty" check.
2. It writes part of the business (the folders, the pillars, the profile).
3. It fails: in the real code `init-venture.ts --legal-form bogus` passes the flags and throws when `venture.schema.json` refuses `venture.json`, after the pillars and the profile are written.
4. The folder is left partial. A rerun is refused with "already exists and is not empty", so the person is stuck until they delete the folder by hand.

`StartRace.cfg` breaks `OneRunPerFolder` in 5 states: two runs both find the folder absent, both pass the check, and both write into it.

The fix, in `init-venture.ts` and `packages/naive/src/engine/start-claim.ts`. A run that finds `.naive-init.lock` is refused before the empty check. After the check, `claimFolder` makes `.naive-init.lock` inside the business folder with `createExclusive`, which only one process can do, and writes into it the claimant's pid and host name (a lock left as a folder or an empty file by an older run counts too); a run that loses is refused with "another run is starting a business there". The check and the claim are two steps, so another run can finish a business and drop its lock between them. The claim therefore reads the folder again once it holds the lock, and refuses a folder that holds anything but the lock ("filled while this run was starting"), removing only its own lock. With that re-check, no run ever writes into a business another run is writing or has finished. After the claim, any exit with a nonzero code (`process.exit` or a thrown error) runs `undo`, which removes what this run made: the business folder when this run created it, else every entry in the folder, which held only the lock at the claim; then each parent folder this run created, with `removeEmptyDir`, which leaves a parent holding anything, so a file a person or another run put beside the folder survives. Only the claim's owner registers that cleanup, so a refused run removes nothing. A finished run removes the lock.

The first fix took the lock without the re-check, and removed the first folder it created recursively, which could be a parent. `StartClaimOnly.cfg` (Fix TRUE, Recheck FALSE) splits check and claim as the code does, and TLC breaks `OnlyOneWriterEver` in 8 states: two runs pass the check, run a claims, writes and finishes and drops its lock, then run b claims and writes into a's finished business. `StartFixed.cfg` (Fix TRUE, Recheck TRUE) passes, 53 distinct states. The model does not cover parent folders; a test does.

#### A run killed by a signal

A run killed by a signal (Ctrl-C, `SIGKILL`) runs no exit handler, so its lock and whatever it wrote stay. The model's `Kill` constant lets one writing run die that way, and `Takeover` says what a later run does with the lock it finds. Two more rules join the four: a partial folder a dead run left is never written into or removed (`NeverTouchesStale`), and a folder whose claimant is dead and that holds nothing but the lock is never stuck (`NeverStuck`, a liveness property checked under weak fairness for each run's check, claim, takeover and rerun).

`StartStuck.cfg` (Takeover "none", the code before this fix) breaks `NeverStuck` in 75 distinct states: run b checks, claims and is killed; run a checks, is refused because the lock is there, runs again, and is refused again, forever. That is the stuck folder a person had to clear by hand.

Three naive takeovers each break a safety rule (3 runs, at most one killed):

- `StartTakeLive.cfg` steals a lock without asking whether its claimant lives (as a lock judged by its age would), and breaks `OneRunPerFolder` in 8 steps: a and b check; b claims; a judges b's lock stealable and takes it over while b is alive; both write.
- `StartTakeBlind.cfg` judges the claimant dead and then removes whatever lock is there, and breaks `OneRunPerFolder` in 12 steps: a claims and is killed; b and c both check and judge a's lock stale; b takes it over; c removes b's fresh lock and takes over too; both write.
- `StartTakeNorecheck.cfg` takes over without reading the folder, and breaks `NeverTouchesStale` in 9 steps: a claims, writes and is killed; b checks, judges the lock stale, takes over and writes into a's partial folder.

`StartStale.cfg` (Takeover "fixed") passes every invariant and `NeverStuck`, 586 distinct states. The old configs keep `Kill = FALSE` and give the same results as before.

The fix, in `claimFolder` (`packages/naive/src/engine/start-claim.ts`) and `packages/naive/src/core/provenance.ts`. The lock names its claimant's pid on its first line and the host name on its second (`nameHolderEffect`). A run that finds a lock reads its holder (`lockHolderEffect`) and asks `holderGone`: a lock is stale only when it names a pid on this host and that pid is not alive, so a lock synced from another machine, an empty lock and a lock left as a folder are always a live claim. A live claim is refused as before. A stale lock on a folder that holds nothing else is taken over: `stealDeadLockEffect`, the same takeover the provenance and timeline locks use, judges the holder again and removes the lock only while it is still the file it judged, then `createExclusive` makes this run's own lock, so of two runs taking over one folder only one wins, and the folder is read again as for any claim. A stale lock on a folder that holds anything else is refused with "was left part written by a run that is gone (pid N, which claimed it with .naive-init.lock): the folder holds what that run wrote, so remove the folder and run again", and nothing in it is removed, the lock included. `init-venture.ts`'s check (`checkFolder`) lets a stale folder that holds only the lock reach the claim. With `--hold` the lock names init's parent (`process.ppid`), which is create-venture holding the claim to the end, so the business it goes on writing is never judged stale while it runs. On the start kind the dead run is the `die` observation, which moves writing to stale, and the takeover is a claim from stale whose `empty` guard is the folder read before the takeover.

`packages/naive/src/engine/default-start-test.ts` replays the paths: a failed run leaves no folder and the rerun succeeds, a failed run in an empty folder leaves it empty, a held lock refuses a second run, which writes nothing, a claim taken after the folder filled is refused and leaves it as it was, and a file put in a parent folder a failed run created survives while the run's own folder is removed. It replays `StartStuck.cfg` with a real signal: a child process claims the folder and kills itself with `SIGKILL`, and the next `init-venture.ts` takes the folder over and finishes; a child that also wrote a file leaves a folder the next run refuses, naming its pid, with the file and the lock untouched; and a lock naming a live pid is refused and left as it was. `packages/naive/src/engine/kinds/start-test.ts` runs the takeover, the refusal and the locks that stay live (a live pid, another host, no pid) on an in-memory file system.

`index.mjs` holds the same claim through its own steps: it runs `init-venture.ts --hold`, which leaves the lock in place when it finishes, naming `index.mjs`'s pid, so one claim spans the whole run. A failure before the install (for example a directory passed as `--dump`, which exists and then fails to copy) runs the same `undo`, which removes the business folder when it was missing before the run, or empties it when it was empty, and then each parent folder that was missing before the run only while it is empty. Before the install it runs `release`, which drops the lock. With a framework older than the start kind it passes no `--hold`, so init releases the claim itself, and a failure in `index.mjs` removes nothing. `packages/create-venture/test.ts` replays the failure.

### The start on the venture graph

The start's state is the node kind `start` on the venture graph's one machine (`packages/naive/src/engine/kinds/start.ts`, tested by `packages/naive/src/engine/kinds/start-test.ts`), one node per business folder: unclaimed, writing, done, undone, filled and stale, with done and filled absorbing. Its events are `claim`, which anyone's run fires and whose guard `empty` is the re-check, `finish` and `fail`, which only the run holding the claim fires, so a refused run removes nothing, and `die`, the evidence's observation that the pid a lock names is gone, which moves writing to stale. A claim from stale is the takeover. `start-claim.ts` asks the kind's `transition` before each move and does the file work through `VentureFs` as Effects, which `init-venture.ts` and `index.mjs` run with `runSync`. The start has no record, because the folder is still being made: its state is observed from the folder, where the lock is writing, or stale when the pid it names is gone on this host, any other entry is filled and nothing is unclaimed.

### 1. A new business, end to end

Trigger: a person runs `naive new kettle`.

1. `index.mjs` reads the folder's start state (`checkFolder`) and refuses one that is filled, claimed, or left part written by a run that is gone, reads the workspace above it if there is one, and asks or defaults the type, role, team, phase and layout.
2. It runs `init-venture.ts --hold`, which claims the folder with `.naive-init.lock` and reads it again, writes the folders, the pillars, `profile.md`, `venture.json`, `AGENTS.md`, the founding decisions, `markets/primary.json` and `industries/primary.json`, each record with a provenance line, and runs `add-department.ts` for each department in the flat and src layouts. It leaves the lock for `index.mjs`, and removes it itself when run without `--hold`.
3. `index.mjs` names the owners in `venture.json`, writes `people/` and decides the `founding-team` decision as the founder's answer when the process is a person, then writes `package.json`, `.gitignore`, the example programs and `.vscode/settings.json`, and removes the lock (the start's `finish`).
4. It installs the framework with the package manager, starts git with a first commit unless the folder is inside a git repository, and adds the venture to `naive-workspace.json`, making the parent folder a workspace when there is none.

Authority: the person who runs it is the founder unless `--observed`. Only a person process approves `founding-team`. Ends: the success message with the commands to run next.

### 2. A run fails partway

Trigger: `init-venture.ts` or `index.mjs` fails after the folder is claimed and before the install. The run exits nonzero and its exit handler removes the business folder it made, or the entries in a folder that was empty, and each parent it made only while that parent is empty. The person fixes the input and runs `naive new` again, which finds the folder absent or empty and starts over. Ends: the error on stderr and no half-made business.

### 3. Two runs name one folder

Trigger: two `naive new` or `init-venture.ts` runs on one folder at once. Both may pass the empty check; only one makes `.naive-init.lock`. The other is refused with "another run is starting a business there" and writes nothing. If the first finishes before the other takes the lock, the other takes it, reads the folder again, finds the business and is refused, removing only its lock. If the first fails, it removes the folder and the lock, so a third run can start. Ends: one business, or none and a clean folder.

### 3a. A run is killed by a signal

Trigger: a person presses Ctrl-C or the process gets `SIGKILL` after the claim. No exit handler runs, so the lock stays, naming the dead pid. The next `naive new` or `init-venture.ts` on the folder finds the pid gone on this host. If the folder holds nothing but the lock, it takes the lock over and starts the business as usual. If the folder holds what the dead run wrote, it is refused, naming the pid, and removes nothing; the person removes the folder and runs again. Ends: a business, or a refusal that says what to do.

### 4. The install fails

Trigger: the package manager exits nonzero. The folder is kept on purpose, with every record written, and the message tells the person to fix the error and run the install in that folder. Git and the workspace are not reached. Ends: a business with no `node_modules`.

```mermaid
sequenceDiagram
  autonumber
  actor P as Person
  participant C as create-venture (index.mjs)
  participant I as init-venture.ts
  participant F as the folder
  participant W as workspace.ts
  P->>C: naive new kettle
  C->>F: absent or empty, else refuse
  C->>I: run the scaffold
  I->>F: create .naive-init.lock naming its pid, take over a dead run's lock on a folder holding nothing else, or refuse (another run, or a dead run's partial folder)
  I->>F: read the folder again, or drop the lock and refuse (filled)
  alt a write fails
    I->>F: remove what this run made
    I-->>C: exit 1
    C-->>P: the error, no folder left
  else all written
    I->>F: records with provenance, the lock kept (--hold)
    C->>F: owners, people, package.json, programs
    alt a step before the install fails
      C->>F: remove what this run made, then the lock
    else
      C->>F: remove the lock (finish)
      C->>F: install (a failure keeps the folder)
      C->>F: git init and a first commit
      C->>W: add the venture to naive-workspace.json
      C-->>P: Success
    end
  end
```

What the model does not cover, and not built: a partial folder a killed run left is refused and never cleaned, so a person removes it (not built); a lock from another host, an empty lock from an older run and a pid reused by another process count as a live claim, so a person removes those too. create-venture's own check reads the start kind's state (`observe`) but takes no claim: two create-venture runs both pass it, and the one whose `init-venture.ts` is refused stops there. The model treats a cleaned folder as absent, while a folder that was empty before is left empty. The model has no parent folders, and a file a person writes inside the business folder itself during a failed run is removed with the run's own. Steps after the install (git, the workspace, the preferences file) are not rolled back.
