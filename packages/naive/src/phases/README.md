# phases

Up: [src](../README.md)

## What this is

The five lifecycle phases as phase modules (EE-126): one folder per phase (discovery, validation, beachhead, scale, platform), each holding a `phase.json` with the phase's question, its stage gate after Cooper's stage-gate (the gate's name, the questions it asks and the exit evidence it requires, each from a venture record type), the function workflows active in the phase (validation, beachhead and scale list `marketing-and-sales/campaign-daily-review`, which is still due only while a campaign is open, EE-186) and the weights that rank decisions across the 13 functions. A phase module has no agent and owns no records: the function agents do the work, and the phase says what counts now. This folder is the one place a phase's name, question and gate are defined. The lifecycle, the route table and Product Anatomy read them from here, and a lifecycle playbook names a gate only when it renames it. The phase's need-now priors are not copied in: the loader derives them from `packages/naive/src/engine/need-now.json` and `packages/naive/src/functions/departments.json`. The weights are unvalidated 0.x priors, each with a reason; the decision queue ranks decisions across functions with them ([`decision-queue.ts`](../engine/decision-queue.ts), EE-127).

Every phase lists the intake of each function whose work it lists. An intake is due until it has finished once ([`due.ts`](../engine/due.ts), EE-182) and the loop leaves a workflow the phase does not list as active alone ([`loop.ts`](../engine/loop.ts), EE-183), so a function the venture adds after Discovery, or a phase it enters without having walked that function's intake, would otherwise get the function's review run while its intake was never started, and a review that waits on the intake meeting would stay blocked with nothing active to unblock it. An intake with a finished run is not due, so listing it again starts nothing for a venture that ran it; an intake walked only in a meeting is still due until a run is recorded. Listing it does mean a phase is not proven until each intake it lists, of a function the venture runs, has a verified run or a meeting closed with its goal reached ([`phase-proof.ts`](../engine/phase-proof.ts), EE-227).

```mermaid
flowchart LR
  PJ["phases/&lt;id&gt;/phase.json<br/>gate, evidence, workflows, weights"] --> LOAD["phases.ts<br/>loadPhase, loadPhases,<br/>phaseWeights, phaseGateRecords,<br/>phasePriors"]
  NN["engine/need-now.json"] -->|derived| LOAD
  DEP["functions/departments.json"] -->|derived| LOAD
  LOAD --> LC["engine/lifecycle.ts"]
  LOAD --> NOW["engine/need-now.ts"]
  LOAD --> AN["product-anatomy/anatomy.ts"]
  PJ -->|read as data| RT["records/routes/routes.ts"]
  PJ --> CHK["checks/check-phases.ts"]
  WF["functions/&lt;fn&gt;/workflows/"] --> CHK
```

## Where things are

| Path | Holds |
|---|---|
| [`phases.ts`](./phases.ts) | The loader, in Effect (EE-125) through `VentureFs`: `loadPhase(id)` and `loadPhases()` (in lifecycle order) check each file's shape (the whole of `packages/naive/src/records/phase-module.schema.json` is the check's job) and fail with `NotFound` or `SchemaInvalid`; `phaseWeights(phase)` gives each function's weight; `phaseGateRecords(phase)` gives the record types its gate asks for as exit evidence, in the gate's order, which the decision queue raises (EE-155); `phasePriors(phase)` derives the phase's need-now priors for record types and functions. Callers that are not Effect run them with `runSync`. |
| [`gate-policies.json`](./gate-policies.json) | How strict each phase gate is (EE-156): per gate item, the record that proves it, how its strength is measured (grade, count, coverage, authority or ambiguity) and the fields it requires, plus the presets lenient, standard and strict, each giving every item a minimum level and a boundary, where fail-closed refuses the phase change and fail-open passes and names the shortfall as an open risk. The levels are very low to high, adapted from GRADE through [`evidence-grade.ts`](../engine/evidence-grade.ts), and every threshold is an unvalidated prior. Only discovery has items so far: customer, problem, alternatives, solution-fit, channel, economic-signal, validation-plan, unambiguous and decision. `unambiguous` is the convergence threshold (EE-264): its measure is the premise lint's ambiguity rate per record type, Naive ships no line for it, so it is reported as not set until the venture sets one under `phase_gates.ambiguity` in `naive.config.json`, and its minimum is high in every preset because an ambiguity measure reads high or very low and only its boundary says what a shortfall does. Its schema is `packages/naive/src/records/phase-gate-policies.schema.json` and its generator [`phase-gate-policies.ts`](../engine/generators/phase-gate-policies.ts). Read by [`phase-gate.ts`](../engine/phase-gate.ts). |
| [`gate-calibration.json`](./gate-calibration.json) | How a venture's gate thresholds follow from its market and industry (EE-157): rules as data, each with an id, the market or industry cells it reads, a plain reason and the mark that its numbers are unvalidated priors. They set the interview counts per level from reachable buyers, raise or make fail-closed the items a high cost of error, a big deal, a long sales cycle or direct network effects call for, shorten how old evidence may be in a fast industry or an emerging market, and say what an override needs and how the problem is confirmed. Its schema is `packages/naive/src/records/gate-calibration.schema.json`. Read by [`gate-calibration.ts`](../engine/gate-calibration.ts). |
| [`spec-gates.json`](./spec-gates.json) | The specification gates and the staffing gate (EE-236): SAD's gate questions for 0A, 0B, 0C, 1A and 1B, each gate named by its question and each answer by the record type and field it is read from, a hole for each question no record type answers yet (reported as not built, never blocking), and the staffing plan a lead drafts once 1B is reached, with its decision, question and candidates. Its 1B `design-written` question is answered by an artifact whose `document_kind` is `software-requirements-spec`, `system-requirements-spec` or `adr` (EE-264). Its schema is `packages/naive/src/records/spec-gates.schema.json` and its generator [`spec-gates.ts`](../engine/generators/spec-gates.ts). Read by [`spec-gates.ts`](../engine/spec-gates.ts) and [`staffing.ts`](../engine/staffing.ts). |
| [`discovery/phase.json`](./discovery/phase.json) | Problem-solution fit. Its active workflows are the intakes of strategy, products and marketing and sales, the strategy review and, since EE-221, the strategy bet review, because a claim the venture is already acting on is attacked from the first phase. |
| [`validation/phase.json`](./validation/phase.json) | Product-market fit: retention holds. Five functions work here (products, marketing and sales, customer service, finance, strategy), each with its intake, and it keeps the strategy bet review active (EE-221), where the registered plans are tested and the dates on the early forecasts arrive. |
| [`beachhead/phase.json`](./beachhead/phase.json) | Repeatability. Eight functions work here (marketing and sales, products, customer service, service delivery, finance, human capital, risk and compliance, capabilities), each with its intake, and each but human capital with another workflow as well: a review, or case triage for customer service. |
| [`scale/phase.json`](./scale/phase.json) | Market leadership with healthy margins. Eleven functions work here, every one but strategy and external relationships, each with its intake, and capabilities adds the postmortem. |
| [`platform/phase.json`](./platform/phase.json) | Others build on it. Eight functions work here (strategy, products, external relationships, IT, risk and compliance, assets, finance, capabilities), each with its intake. |

## Run and test

- `node packages/naive/src/checks/check-phases.ts [--json]` checks every phase module: present, valid, at its step, a gate that asks something and requires evidence whose source is a record type, active workflows that exist, weights over exactly the 13 functions summing to 1, need-now priors for the phase, and no gate defined twice. It exits 1 on a finding and 2 when a framework file cannot be read.
- `node packages/naive/src/checks/check-phases-test.ts` breaks each rule on copies and tests the loader and the generator (`packages/naive/src/engine/generators/phase-module.ts`); `node test.ts` runs it.

## How it connects

- Called by: [`lifecycle.ts`](../engine/lifecycle.ts), [`need-now.ts`](../engine/need-now.ts), [`anatomy.ts`](../functions/products/frameworks/product-anatomy/anatomy.ts) and [`check-phases.ts`](../checks/check-phases.ts). The lifecycle holds a phase on its gate's evidence twice: [`phase-proof.ts`](../engine/phase-proof.ts) until each record type it names is recorded, and [`gap.ts`](../engine/gap.ts) while a gap on an accepted part of the target architecture whose slot reads one of those record types holds (EE-269). [`routes.ts`](../records/routes/routes.ts) reads the `phase.json` files as data, because the records unit comes before this one.
- Calls: [`core/effect`](../core/effect/README.md) only. It checks each file's shape itself, so it never depends on the record validator, which a host or a test may replace.

## Not built

- Gate policies cover discovery only; the later phases have no gate items yet.
