# Phases, subphases, checkpoints and exit playbooks

Status: proposed, for Torian. Written 2026-11-30 from the project thread "Shape agent-first navigation for Mentura". Nothing here is built. Torian's decisions in that thread: checkpoints are milestones inside phases, not only the phase gates; a founder may run several exit playbooks at once, each with its own pre-registered threshold; Strategyzer's *Testing Business Ideas* (Bland and Osterwalder, 2019) is the reference library for experiments; each phase is broken into subphases; code must be able to tell where a business is; and every subphase says whether it runs in order or in parallel.

## 1. The model in one paragraph

A phase is made of subphases. Each subphase has an entry checkpoint (the records that must exist before it starts) and an exit checkpoint (the records that show it is done). A checkpoint met unlocks named capabilities, such as building the website, publishing it, sending outreach or taking payments. Some subphases run in order: the next starts only when this one exits. Others run in parallel: they start together and must all exit before the phase moves on. Exit playbooks are the experiments a founder runs inside the parallel subphases, each pre-registered, each ending in a decision. Where a business stands is never stored: code works it out from which records exist and who accepted them.

## 2. Standards it follows

| Concept | Standard | What it gives us |
|---|---|---|
| Phases with gates | Stage-Gate (Cooper) | A gate decides go, recycle, hold or stop. Naive already has go and recycle |
| Subphases in order or in parallel | Harel statecharts, W3C SCXML | Compound states with sequential substates, and parallel (orthogonal) regions that join |
| Experiments | *Testing Business Ideas* (Bland and Osterwalder, 2019) | A library split into discovery experiments and validation experiments, matching Naive's first two phases |
| Pre-registered tests | Naive's pre-registration (EE-220) | Each experiment states its measure and threshold before it runs |

"Synchronous" in this design means in order (a sequential substate). "Asynchronous" means in parallel (an orthogonal region).

## 3. Subphases

```mermaid
stateDiagram-v2
  state Discovery {
    [*] --> D1_Frame
    D1_Frame --> D2
    state D2 {
      [*] --> Customer
      --
      [*] --> Problem
      --
      [*] --> Alternatives
    }
    D2 --> D3_Talk
    D3_Talk --> D4
    state D4 {
      [*] --> Experiment_1
      --
      [*] --> Experiment_n
    }
    D4 --> D5_Decide
  }
  Discovery --> Validation: problem-solution fit
  state Validation {
    [*] --> V1_Offer
    V1_Offer --> V2
    state V2 {
      [*] --> Validation_experiments
      --
      [*] --> Usage_and_feedback
    }
    V2 --> V3_Decide
  }
  Validation --> Beachhead: product-market fit
```

### Discovery: "Does a real problem exist, and who has it?"

| Subphase | Runs | Entry checkpoint | Exit checkpoint | Unlocks |
|---|---|---|---|---|
| D1 Frame the idea | In order (first) | venture.json | idea recorded, founder profile, first goals, a registered pre-registration for the first test | The rest of the strategy intake; interviews |
| D2a Customer | In parallel with D2b and D2c | D1 exit | A draft customer profile (icp: who, where to find them) | Interview recruiting |
| D2b Problem | In parallel | D1 exit | A draft problem (statement, segment) | |
| D2c Alternatives | In parallel | D1 exit | Competitor records and a market anatomy with its cells marked known or unknown | |
| D3 Talk to customers | In order, after all of D2 | D2 exits | Interviews coded against the problem, as many as the pre-registration set | **Public test page**: build and publish the website (brand optional, default theme), a booking page |
| D4 Test interest | In parallel, one region per experiment the founder chose | D3 exit, plus for any public experiment: an offer statement (value proposition) and a registered pre-registration for that experiment | Each experiment's pre-registration has a result and a verdict | Outreach, ads within the token and money budget, a waitlist form |
| D5 Decide | In order (join) | Every D4 region exited | The phase gate decision: go, recycle or stop, by a person | Validation |

Experiments from the catalog (`packages/naive/src/functions/strategy/experiments.json`) that fit D4, by title and id: Customer Interview (`customer-interview`, also D3), Search Trend Analysis (`search-trend-analysis`), Explainer Video (`explainer-video`), Simple Landing Page (`simple-landing-page`, a smoke test), Paper Prototype (`paper-prototype`), Boomerang (`boomerang`, testing a competitor's product) and Discussion Forums (`discussion-forums`). Any experiment that is public needs the D4 public checkpoint first.

A catalog experiment's `phase` is how *Testing Business Ideas* files it, not which subphase may run it. The two usually agree and sometimes do not: Simple Landing Page is filed under validation, because the Experiment Library groups it under Validation, Call to Action, and it is named here as a D4 experiment. Code that offers a subphase its experiments must therefore read a list like this one, not filter the catalog by `phase`.

### Validation: "Will people adopt this solution and keep using it?"

| Subphase | Runs | Entry checkpoint | Exit checkpoint | Unlocks |
|---|---|---|---|---|
| V1 Define the offer | In order | Discovery gate passed | A validation solution, a product card, a pricing hypothesis, a registered pre-registration per experiment | Product page and trial signup page |
| V2a Validation experiments | In parallel with V2b | V1 exit | Each experiment's result and verdict | **Payments** (pre-sale, deposit, paid pilot) through a person-approved spend or charge decision class |
| V2b Usage and feedback | In parallel | First users from V2a | Feedback records, retention measured, a product-market-fit record | Customer-service intake |
| V3 Decide | In order (join) | V2a and V2b exited | Product-market fit gate decision by a person | Beachhead |

Experiments from the catalog that fit V2a, by title and id: Presale (`presale`), Mock Sale (`mock-sale`), Letter of Intent (`letter-of-intent`), Crowdfunding (`crowdfunding`), Concierge (`concierge`), Wizard of Oz (`wizard-of-oz`), Single Feature MVP (`single-feature-mvp`) and Demo Pitch (`demo-pitch`).

This list was eight, not the ten first written here. A paid pilot or trial run and a landing page that shows the price are in neither *Testing Business Ideas* nor *The Real Startup Book*, so the catalog does not carry them and neither does this list. A venture that wants one runs it as its own pre-registration without a catalog entry.

### Beachhead, Scale and Platform (first pass, to refine)

| Phase | Subphases |
|---|---|
| Beachhead | B1 Choose the segment and go-to-market (in order); B2 Repeatable acquisition and B3 Repeatable delivery and support (in parallel); B4 Unit economics (in order); B5 Decide (join). The full marketing site unlocks at B2 |
| Scale | S1 Plan and budget (in order); S2 one parallel region per function scaling; S3 Decide (join) |
| Platform | P1 Open interfaces and partners (in order); P2 Ecosystem and risk (in parallel); P3 Decide (join) |

## 4. The conversation loop, used in D3, D4 and V2

1. A person books a call on the site's booking page (unlocked at D3).
2. A meeting record is created with the outside invitee (a field meetings lack today).
3. The meeting happens on Google Meet or Zoom. The recording and transcript attach through a connector.
4. Meeting memory proposes facts and decisions. Interview coding proposes codes. The interview or feedback record is written.
5. A follow-up is drafted. Sending it is a message to someone outside, so a person approves it.
6. The record counts as evidence toward the experiment's pre-registered threshold.

The website is the public front. The records are where it is all kept.

## 5. Where a business is, in code

- Each phase's subphases are data: id, order or parallel region, entry checkpoint and exit checkpoint, each checkpoint a set of record, meeting and decision requirements in the shape the prerequisites lock already reads (EE-217).
- `positionOf(venture)` is a pure function: it returns the active subphases (several when parallel regions are open), which checkpoints are met and which are not, and what each unmet one needs. Nothing about position is stored, so it cannot drift from the records.
- A capability registry maps each capability (site build, site publish, booking, outreach, payments) to the checkpoint that unlocks it. The router refuses an action whose capability is locked, the way the beta gate refuses a locked route today.
- Properties proved in Lean, as Naive already does for workers and gaps: a subphase is active only if its entry checkpoint is met; a join is passed only when every parallel region has exited; a recycle moves back and never skips; position is a function of records alone.

## 6. What Naive reuses and what it adds

| Reuses | Adds |
|---|---|
| Phase modules and gates; the prerequisites lock's record, meeting and decision requirements; pre-registrations and bets; validation records; meetings and meeting memory; the copy and publish gates; the beta gate's router refusal; time-box exit criteria | Subphase data per phase; a checkpoint record shape; a capability registry the router enforces; `positionOf`; an experiment catalog from *Testing Business Ideas*, each experiment a workflow with its site page and evidence; the conversation-loop workflow; an external invitee on meetings; a follow-up message record; locking the site workflows behind the D3 checkpoint |

## 7. Questions still open

- Thresholds: Naive ships none and each business sets its own in its pre-registrations. Starter defaults per experiment could come from *Testing Business Ideas*, labelled as examples.
- The Beachhead, Scale and Platform subphases are a first pass.

## Sources

- Robert G. Cooper, *Winning at New Products* (Stage-Gate).
- David Harel, "Statecharts: a visual formalism for complex systems" (1987); W3C, State Chart XML (SCXML), 2015.
- David J. Bland and Alexander Osterwalder, *Testing Business Ideas* (Wiley, 2019).
- Naive: phase modules, EE-217 prerequisites, EE-220 pre-registration, EE-200 meetings, EE-263 meeting memory, EE-216 copy gate, EE-025 publication, the beta gate.
