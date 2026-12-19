---
name: self-improve
description: The recursive self-improvement loop. Every run leaves the system measurably faster or better than it found it, and proves it. Use at the end of every task, run or session; whenever Torian corrects you or repeats an instruction; whenever something failed, was retried, waited or was redone; whenever a number got worse; and whenever Torian says improve, learn, get better, faster, recursive, self-improve, lessons or retro. Works with ship-loop (shipping speed) and pstack's /reflect (a deep pass over one transcript).
---

# Self-improve

Each run ends by making the next run better. One change per run, measured, kept only if the number moves. Lessons go into structure (a script, a check, a CI job, a skill's steps), not into memory of what went wrong.

## When it fires

- **End of every run** that built, shipped, researched or wrote something: run the loop once.
- **A correction from Torian,** or an instruction he has given before: that is a lesson the system failed to keep. Run the loop on it now.
- **Waste:** anything retried, redone, waited on, cancelled, or blocked by a permission. Note it as you go, so the loop has evidence.
- **A number got worse** (from ship-loop's measurement or any metric below).

## The loop

1. **Observe.** List what slowed the run or reduced quality, each with evidence: a timing, a count, a failed check, Torian's words. Use numbers, not impressions.
2. **Pick one.** Choose the item with the largest cost times how often it recurs. Ignore one-offs.
3. **Find the root cause.** Ask why until you reach something a change can remove. "The worker forgot the registry" is a symptom. "Nothing checks the registry before push" is a cause.
4. **Change one thing, structurally,** preferring the first option that fits:
   1. Delete a step that adds no quality (pstack: Subtract Before You Add).
   2. Automate it: a script, a check, a CI job, a hook.
   3. Change the order: run it in parallel, earlier, or once instead of several times.
   4. Edit the skill that should have prevented it (its steps or its description, so it fires).
   5. Only then add words to a checklist.
5. **Prove it.** Show the change works now: run the script, trigger the check, show the failing case caught.
6. **Record it** as one line in the ledger (below): the date, the problem and its number, the change, and the metric to watch.
7. **Check the last change.** Read the previous ledger lines for this area. If a change did not move its number after two runs, revert it or replace it, and say so. A change that made anything worse is reverted immediately.
8. **Prune.** Remove checklist lines that a script now enforces, and lessons that no longer apply. The skills should get shorter as the system gets better.

## What to measure

| Area | Metric | Source |
|---|---|---|
| Shipping | hours from PR open to merge (median and p90), open PRs older than 24h | `packages/daedalus/scripts/ship/cycle-times.sh` |
| CI cost | Actions minutes per merged PR, cancelled and failed runs | `packages/daedalus/scripts/ship/cycle-times.sh` |
| Quality | defects caught after merge, verifier FAILs, reverted PRs | GitHub, verifier comments |
| Torian's time | corrections and repeated instructions per session, questions he had to answer | the transcript |
| Agent efficiency | worker time to push, retries, redone work | agent reports |

## Where a change goes

| Lesson about | Goes to |
|---|---|
| How PRs flow, CI, merging | ship-loop skill, `.github/workflows/ship-steward.yml`, or a CI job |
| How code is built or verified | a repo check or script, and the repo's AGENTS.md |
| A skill that should have fired | that skill's description |
| How Torian wants to work | memory (a feedback memory) or the owning skill |
| pstack itself | a copy outside `plugins/cache/`, through pstack's `/reflect`, which Torian runs |

## Guardrails

- **Never trade quality for speed silently.** Removing a gate needs evidence that it caught nothing the remaining gates miss. Name the evidence in the ledger line.
- **Never weaken safety:** permissions, security rules, the required checks or the independent verifier. To change those, propose to Torian with the numbers.
- **Never edit what judges you.** A gate, a check, a verifier's rubric, a test registry or a metric you are measured on stays untouched, even when the lesson is about it: put the proposed diff in the PR body and say a person must apply it. The one exception is appending a single dated line to a Lessons or Ledger list.
- **One change per run,** so each effect can be measured on its own.
- **Reversible changes go ahead.** Global rules (`~/.claude/CLAUDE.md`, `~/.claude/rules/`), hooks and settings are persistent configuration: propose them, and apply only after Torian says yes.
- **Never edit under `~/.claude/plugins/cache/`.**

## Running constantly

- **Each session:** the loop runs at the end of every run (above). Report the change in one line in the final message: "Improved: <change>, watching <metric>."
- **On GitHub:** the ship steward's daily `learn` job runs this loop for shipping, and opens one PR.
- **Weekly:** read the whole ledger, find a pattern no single run shows, and propose one larger change to Torian.

## Ledger

Append-only. Newest last. One line each: `date | area | problem (number) | change | metric to watch | result`. Fill in `result` when you check it on a later run.

- 2026-11-30 | shipping | full suite ran locally and in CI, workers sleep-polled CI, about 41 PRs open, median 1.6h and p90 20.8h open to merge, test job median 32m and max 101m | ship-loop flow (one suite run, background CI watch, merge on PASS and green) plus the ship steward (#318) | p90 open to merge, open PRs over 24h, test job minutes | 2026-12-17: median 0.3h, p90 1.3h, 4 PRs over 24h, test median 9m and max 57m, so it moved
- 2026-11-30 | merging | squash-merging a stack's base with --delete-branch closed #282 | ship-loop rule, and the steward's retarget job moves children to main on merge | stacked PRs closed by accident | pending
- 2026-12-17 | CI cost | 302 of 774 test runs cancelled (39%, was 27%), 42 of 151 in one half day were pushes to main cancelled by the next merge, so main rarely finishes a suite | proposed, not applied: a push to main gets its own concurrency group and is not cancelled (diff in the PR body, a person applies it, it edits .github/) | test runs cancelled per 7 days, and test runs that finish on main | pending
