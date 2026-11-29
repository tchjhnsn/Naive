---
name: tool-selection
description: "Help someone choose the tools for a layer (knowledge, operations, execution, evidence, governance, interface, purpose) by offering situation questions, only when they want help. Triggers: which tool should I use, Obsidian or Notion, what should we use for, compare tools, I'm not sure what to use, switching tools. Do not trigger when the person already names their tools."
type: skill
source: hybrid
created: 2026-10-26T21:57:48Z
ai-model: claude-opus-5.5
tags: [skill, everything-ecosystem, tooling, tool-selection, typesafe]
---

# tool-selection

Every layer has a tooling record (`<layer>/tooling/integrations.json`). This skill helps fill it when someone wants help deciding. It is opt-in: most people arrive knowing their tools, and for them the job is only to record what they use.

## When to run

- **Run** when the person asks for help choosing, compares tools, says they are unsure, or is about to switch.
- **Offer once** (one line, easy to decline) when a choice looks hard to reverse: data would move into a proprietary format, many people or agents would depend on it, or it holds sensitive material.
- **Do not run** when the person names their tools. Record them as `in-use` and move on. If they name a tool and ask for nothing else, do not second-guess it.

## What to be opinionated about

Two things are not neutral preferences, and an agent says so before the questions start.

- **A tool that leaves the activity unrecorded is a blind spot.** An agent's work is visible by construction, because every write goes through the router and appends to the provenance log (EE-031). A person's work is visible only as far as a tool captures it, so a tool with no record of the activity itself means nothing in the venture can tell whether the work happened, who did it or what was said. Say which activities a candidate would leave invisible, by name, before anything is scored.
- **Owning the tooling is the default.** The record of what the venture did is the venture's asset. A tool that holds it in a store the venture cannot read out, or cannot leave, makes every later choice the vendor's. The runner-up to a tool the venture runs itself has to beat it on something the venture needs now, not on convenience.

Neither is a veto. Recording needs a lawful basis the other party was told about, a retention period and a way to erase it, and some records can only live on a rail the venture cannot be (`capability-clusters.json`). Those are the trade-offs to put in front of the person, not to settle for them.

## Visibility and ownership for a goal or an activity

Use the visibility rubric (`packages/naive/src/functions/it/visibility-rubric.json`, EE-222) when someone asks which tool should cover a goal or an activity, or when a candidate tool would hold a record of work people do. It scores five criteria: a record of the activity itself (0.3), who holds the record (0.25), getting the record out (0.2), telling the system as it happens (0.15) and consent, retention and deletion (0.1, a gate). The weights are unvalidated priors a venture replaces under `visibility` in `naive.config.json`. It does not score what a tool costs or what it costs to leave; those are the questions below.

1. Start from what the venture already knows: `naive tools recommend [--goal <id>] [--activity <id>] [--function <id>]` says which activities the goal needs to be visible, which of them nothing records today, the channel each one is performed on and the tool kinds that could cover it, scored. Read its blind spots out loud.
2. Ask the person for the must-haves (a criterion and the lowest score it needs, such as 3 on `activity-record` for every meeting that sets a goal) and for any weight that differs from the rubric's. A weight of 0 leaves a criterion out of the score and never out of the blind spot.
3. Score each serious candidate against the criterion's described levels, with a reason that cites a reference, a decision or a file for every score. The rubric's tool kinds carry prior scores for the kind; a real product is scored on its own.
4. Rank with `scoreTools(rubric, candidates, { weights, must })` in `packages/naive/src/engine/visibility-rubric.ts`. A 0 on the consent gate or a score below a must-have rules a candidate out whatever its other scores. Totals within the tie band are a tie.
5. Give the person the ranking, the blind spots, the runner-up and what would change it. A score never decides. `naive tools recommend --propose` files the question as one open decision per function, drafted by that function's agent, with every candidate as an option so the choice stays open; a person decides it, or withdraws it (`mentura withdraw`). To keep a choice as a worked example, add it with the generator (`node packages/naive/src/engine/generators/visibility-rubric.ts`) and check it with `node packages/naive/src/checks/check-visibility-rubric.ts`.

## Principles for the questions

The questions are for the person, to help them decide. They are not a form. A layer's `tooling/questions.md` gives the dimensions that matter for that layer and example questions. Only the knowledge layer ships one so far (`packages/naive/src/records/layers/knowledge/tooling/questions.md`). The examples show the kind of question to ask; they are not a script, and the agent should ask others when the situation calls for it.

1. **Ask about the situation, not the tools.** "Who edits this?" beats "Do you want real-time collaboration?". Tool features come in only when the presets are compared.
2. **Ask only what can change the answer.** If every remaining candidate answers a question the same way, skip it. Stop when the ranking is clear.
3. **Start from what exists.** Ask what they use today and what it would cost to move. Current tools are candidates like any other, and switching cost counts.
4. **One narrow judgment per question.** Each question is a choice from a set (with "none of these"), a score on described levels, or a yes/no likelihood. That keeps answers scoreable and comparable.
5. **Separate must-haves from preferences.** A must-have ("must stay on my machine", "agents must be able to write to it") rules a tool out. Preferences are weighted. Never let strong preferences buy back a failed must-have.
6. **Weigh risk separately from fit.** For each leading candidate, ask how costly it is to be wrong and how hard to undo: lock-in, export quality, who else depends on it. A close fit on a hard-to-reverse choice is worth a pause; a close fit on an easy one is not.
7. **More than one tool per layer is normal.** A vault for working notes and a repo for docs as code is a combination, not a failure to choose. Say which job each tool does.
8. **Say what the person gave up.** The result names the tool, the reasons, the runner-up and what would make the runner-up the better pick.

## How to score

Recommended: **Jev plus a reasoning model**, each doing what it is good at.

- The **reasoning model** reads the situation, picks which questions to ask (using the principles and the layer's dimensions), turns the person's answers into the typed judgments, checks must-haves, judges risk, and writes the explanation.
- **Jev** (TypeSafe) scores the typed judgments for each candidate against the layer's presets and returns probabilities. It is fast, cheap and consistent, but gives no reasons and jitters by a few hundredths, so near-equal scores are reported as a tie band, not an order.
- Jev is asked through Naive's one judge seam (EE-252): `NAIVE_JUDGE_CMD` on a laptop, the host's judge hook when hosted. Naive holds no TypeSafe key. Without a judge, the reasoning model scores alone and says so. Sending project details to a judge is something a person turns on, with `judge.send` and `judge.set_by` in `naive.config.json`.

This follows MAD's scoring contract (MAD requirements 13 and 14: typed judgments, weights kept separate, must-holds checked apart from weighted sums).

## Choosing a language for a system

A programming language is a tool choice like any other, and a hard one to reverse. Use the language rubric (`packages/naive/src/functions/it/language-rubric.json`, EE-189) when someone asks which language a new system should be written in, or proposes writing part of the venture in a language other than the one it already uses. Do not use it for a system that already runs in the venture's language with no reason to move: Naive is TypeScript on Effect, with Lean 4 for proofs, and its worked examples say why.

1. Name the system and its target first: browser, edge, server, device or a build in CI. The target often rules a language out before anything is scored.
2. Ask the person for the must-haves (a criterion and the lowest score it needs, such as machine-checked proof for a system that must prove a property) and for any weight that differs from the rubric's defaults. The default weights are unvalidated priors; a weight of 0 leaves a criterion out.
3. Score each serious candidate on each criterion against the criterion's described levels, with a reason that cites a decision, a reference or a file for every score. Do not invent statistics or score from popularity.
4. Rank with `scoreLanguages(rubric, candidates, { weights, must })` in `packages/naive/src/engine/language-rubric.ts`, or from the command line with `naive languages score <file.json>`, a file of `candidates` and the system's optional `weights` and `must` (`naive languages` lists the criteria to score). A 0 on a gate criterion (runtime fit, licence) or a score below a must-have rules a candidate out whatever its other scores. Totals within the rubric's tie band are a tie.
5. Give the person the ranking, the runner-up and what would change it. A score never decides: a person decides, and the output says so. To keep the choice as a worked example, add it with the generator (`node packages/naive/src/engine/generators/language-rubric.ts`) and check it with `node packages/naive/src/checks/check-language-rubric.ts`.

## Recording the result

Update `<layer>/tooling/integrations.json`: chosen tools `in-use` with a `reason`, serious alternatives `candidate`, and ruled-out tools `rejected` with the must-have they failed. Credentials are named by environment variable only.
