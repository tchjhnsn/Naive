---
name: ship-loop
description: Ship quality code fast and get faster each run. Use whenever a run opens, verifies, rebases or merges PRs, whenever several workers build in parallel, when Torian asks why shipping is slow, and at the end of every multi-PR run to measure cycle time and learn one lesson. Works beside pstack, and does not replace it. Triggers include ship, merge, backlog, open PRs, CI is slow, speed, cycle time, verify, stacked PRs and "why is this taking so long".
---

# Ship loop

pstack says how to build each unit well. This skill covers how units flow to main: one path for every PR, a measure for each run, and one lesson taken from each run. Quality is guaranteed by the gates that actually catch bugs. Speed comes from never running a gate twice and never waiting when a background watch can do the waiting.

## What guarantees quality (keep all of these)

On 2026-11-30 these were the gates that caught real defects:

1. **The independent verifier.** It found the P4 templates missing fields, the R3 README overclaim, and seven issues in P5.
2. **CI's full suite, once.** It caught the registries and generated files that workers missed locally: direct-writes.json, a stale LAYERS_AND_KITS file, and one wrong case in a new test.
3. **Typed and structural checks:** the type gate, the layer and dependency rules, and check-docs-claims.

Nothing else is a quality gate. Running the full suite locally, re-running it after a rebase that touched no code, and running CI again on main after a squash merge add time and catch nothing new.

## One path per PR

1. **Before push (minutes, not an hour):** run `node scripts/quick-check.ts`, then the pre-push list below. Quick-check runs only what the change touches: each `node test.ts` step whose path changed or whose script names a changed file, ESLint on the changed files, the type gate, the docs claims check for changed Markdown, a generated doc's stale check, and under `site/` the site test that names the file plus the content check and the build. `--list` prints what it would run without running it. Never run the full `node test.ts` locally.
2. **Push after every verified commit.** A network drop on 2026-11-30 cost three workers' unpushed work.
3. **Open the PR ready for review,** then hand back. Workers never sleep-poll CI. Marking it ready is what starts CI: `test.yml` runs on `pull_request: ready_for_review` and by hand, not on a push, so opening it as a draft and marking it ready later costs a cycle.
4. **The verifier and CI run at the same time.** Start the verifier the moment the PR exists. It reads the diff and runs only the targeted tests, aiming for under 20 minutes.
5. **A verdict names the commit it judged.** The first line of the verifier's comment is `PASS <sha>`, `PASS+NOTES <sha>` or `FAIL <sha>`, where `<sha>` is at least the first 7 characters of the head commit it read. The steward accepts a PASS only for the head it names, so a verdict written without the sha, or for a commit that has since been replaced, merges nothing. After a push, verify again and post a new PASS for the new sha. A FAIL posted after a PASS blocks the merge until a newer PASS arrives.
6. **The orchestrator watches CI** with one background `gh pr checks <n> --watch` per PR, never a loop inside a worker.
7. **Merge on PASS plus green CI,** immediately, without a further review round.

## Pre-push list (the repeat CI failures)

These caused most of the red CI runs and the stuck stacks. Check each one before pushing:

- docs-required: a README beside every changed code folder, or a `No docs change: <reason>` line in the PR body when that is honestly true.
- Registries a new file must join: `test.ts`, `platform/direct-writes.json` (any `writeFileSync`), the EE-095 bypass guard REGISTRY (`check-*` and gate files), and the naive-cli-test `notVenture` set.
- Generated files: run each generator's `--check` (record types, LAYERS_AND_KITS, Lean cases, terms/admitted.json).
- Decision ids: the EE id you add must be free on current main.

When one item causes a second failure, encode it as a script or check (pstack: Encode Lessons in Structure) and remove it from this list.

## Merging

- **Get approval once, at the start.** In auto mode, merging PRs nobody named is blocked. At the start of a multi-PR run, name the PRs and ask Torian once: "merge each on verifier PASS and green CI?" His yes covers the run.
- **Stacks:** never squash a stack's parent with `--delete-branch`. Deleting the base branch closes every child PR (#282 on 2026-11-30). Instead, land the stack as one PR: `git rebase --onto origin/main <parent head sha> <top branch>`, push it as one branch, and merge it once CI is green. Or merge bottom-up, retargeting each child to main before you delete anything.
- **Avoid deep stacks.** Branch each unit off main when it does not need its predecessor's code. A stack deeper than three is a planning smell.
- **WIP limit:** a thread keeps at most about five PRs open. Merge before you start more work. A PR open longer than 24 hours is backlog: triage it in the same session, and close it, land it or name its blocker.

## The ship steward (GitHub Actions)

`.github/workflows/ship-steward.yml` does the merging and learning on GitHub, so no session has to watch CI:

- **merge** (script, no model): when the test workflow finishes green, or the owner comments PASS, it squash-merges a PR that has every check green and an owner PASS naming that exact head commit (format in step 5 above). The verifier's PASS comment is the trigger, so a session's job ends at posting PASS. The merge passes `sha`, so a push that lands between the guards and the merge fails the merge instead of landing unverified code.
- **Dispatch before merge.** `test.yml` runs on `pull_request: ready_for_review` and by hand, so a commit pushed after that has no run of its own and there is nothing for the steward to read. When every other guard passes and the head commit has no green `test` check, the merge job starts `test.yml` on the head branch (`actions: write`, `createWorkflowDispatch`), comments why, and stops. That run's completion fires the steward's `workflow_run` trigger, and the merge job reads the head's checks again and merges. So a PASS on a pushed commit is enough: nobody has to mark the PR draft and ready again to get a run. Two things follow from it. A dispatched run carries no `workflow_run.pull_requests`, so both the merge and fix jobs find the PR by the run's head branch. And the dispatch uses the branch's own `test.yml`, so a branch that predates `workflow_dispatch` in that file is refused, and the steward reports it as the blocker: merge main into the branch and PASS again.
- **retarget** (script): when a PR merges, its children move to main, so a stack never closes. Events raised by GITHUB_TOKEN start no workflow, so the `pull_request: closed` job only ever sees a merge a person made. The merge job retargets its own merges itself, in the same job, right after merging.
- **fix** (Claude): when the test workflow fails on a PR, Claude fixes it, at most twice per PR, and never merges. It runs the head's own code with the token, so it acts only on a PR from this repository whose head commit Torian authored, or that the fix job itself made: `claude[bot]`'s commit carrying a `Steward-Fix:` trailer, which is what lets the second try run on top of the first. It checks out that exact commit rather than the branch tip, and the push step refuses the fix when the branch moved while Claude was working.
- **learn** (Claude, daily): runs this skill's "Learn one lesson per run" against `scripts/ship/cycle-times.sh` and opens one PR. It never merges, and it cannot: see the person-only paths below.

**What a person merges.** The steward merges only a PR Torian opened, and only when it touches none of these paths, under a file's old path as well as its new one, so moving a file out of a guarded path is guarded too:

- `.github/` — the steward itself and every other workflow and gate.
- `.claude/` — the skills that tell the steward and the learn job what to do.
- `scripts/ship/` — the metric the learn job is scored on.
- `packages/naive/src/checks/check-docs-claims.ts` — a gate that runs on every PR.

So the optimizer cannot change its own judge. A learn PR is from `claude[bot]`, and the author rule alone is enough to keep it waiting for a person; when its lesson appends a Lessons or Ledger line under `.claude/`, it fails the path rule too. When the lesson is a change to a gate, a check, the verifier's rubric, a metric or a skill beyond one appended Lessons or Ledger line, the learn job puts the proposed diff in the PR body instead of editing the file.

It also never merges a PR carrying the `hold` label. A merge made with GITHUB_TOKEN starts no workflow on main. To keep a PR out of its hands, label it `hold`.

## Measure every run

At the end of any run that merged or opened PRs, run:

```
scripts/ship/cycle-times.sh <owner/repo> <since YYYY-MM-DD>
```

It reports the median and p90 hours from open to merge, the open PRs oldest first, and each CI workflow's median wall-clock minutes with failure and cancellation counts. Wall clock runs from a run's creation to its last update, so it includes queue time and is not billed Actions minutes. The runs API returns at most 1000 results for any `created` filter, so it reads the window one UTC day at a time and sums the days: every run in the window is counted, and a day that reaches 1000 is named in the output as undercounting. Read it from GitHub every time, and never log by hand.

## Learn one lesson per run (the recursive part)

1. From the measurement, name the single slowest stage, with its number. For example: "the test job's median is 32m, max 101m, and it runs serially."
2. Name the one change that removes that stage. Prefer a structural fix (shard a job, add a check, script a step) over more prose here.
3. Make the change if it is in scope and reversible. If not, propose it to Torian with the number.
4. Add one line to Lessons below, with the date, the number before, and the change. At the next run, check whether the number moved. If it didn't, the lesson was wrong: replace it.
5. Remove lessons that a script or check now enforces.

For a deeper pass over a whole transcript, Torian can run pstack's `/reflect`. This skill does the per-run step automatically.

## Lessons

- 2026-11-30. Baseline: 48 PRs merged since 11-29, median 1.6h and p90 20.8h from open to merge. The `test` job had a median of 32m and a max of 101m, with 29 of 108 runs cancelled by later pushes, and about 41 PRs were open, 16 of them over a day old. Causes: the full suite ran locally and in CI, workers sleep-polled CI, merges went one at a time, a deleted stack base closed its children, and old PRs were never triaged. Changes: the one-path flow above, CI decluttered in its own thread, and the backlog triaged. Next: shard `node test.ts` across a CI matrix so the test job finishes in about 10 minutes.
