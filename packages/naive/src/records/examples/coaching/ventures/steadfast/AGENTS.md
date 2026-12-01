# AGENTS.md: steadfast

The map of Steadfast Coaching for agents. Read it, then a route's layout, before writing anything here. Everything in this business is an invented example.

## What this is

An online strength and nutrition coaching business for busy parents, run by Maya Okafor (`p-maya`) from Columbus, Ohio, with one assistant coach, Daniel Reyes (`p-daniel`). Phase: beachhead. Only Maya decides; agents draft and she approves.

## Where things are

| Path | Holds |
|---|---|
| `venture.json` | The business's machine fields: promise, phase, industry, functions |
| `foundation/` | Goals, requirements, the customer profile, bets, the pre-registration and the target |
| `decisions/` | Decided and open decisions, such as `price-monthly` and `in-person-workshops` |
| `product/`, `products/` | The `coaching` product, its capabilities and version scopes |
| `service-delivery/` | Service offers and client engagements |
| `operations/` | Activity assignments, element owners, lead plans, the `fall-reset` time box, meetings, workers and the coaching team |
| `capabilities/` | The onboarding and weekly check-in processes, and postmortems |
| `evidence/results/` | Results that prove a goal, a test or a requirement |
| `knowledge/` | The source map and model judgments |
| `raw/` | Raw sources, dumps and their triage runs |
| `artifacts/` | Documents built from records, such as the one-pager |

## How to work here

- List the routes with `mentura routes`. Read a route's `layout` and `template` before you write to it.
- Write through the router (the CLI or the MCP server), not by editing files. Every write is checked against its schema and recorded in `provenance.jsonl`.
- A write that fails closed comes back as a draft in `_drafts/`. Maya accepts it with `mentura accept`.
- Never read or send anything under `_private/` to a model. Client health questionnaires never enter this folder.
- Every weekly check-in is answered within 24 hours (`reply-24h`). Flag a check-in that reports pain to Maya at once.
- A deeper AGENTS.md adds to this one for the routes under it; the nearer one wins.

## Instructions

phase: beachhead
voice: plain words, warm and direct, in Maya's own terms; never shame a missed week
private: _private/
