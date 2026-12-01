# Product pillar

What Steadfast Coaching makes: its core product (in `venture.json`), its products (in `products/`), and what each needs to be specified, built, shipped and operated.

Guide: [product pillar](../../../../../../../template/governance/pillars/product.md)

## The product

One product, `coaching`: online strength and nutrition coaching for parents aged 30 to 50 who stopped training after having children. It is a service product, delivered by two coaches with agents in support.

## Capabilities

- `program-design` (live): a strength program written for each client's week, never more than three hours.
- `weekly-check-in` (live): a check-in form each week, answered by a coach within 24 hours.
- `nutrition-guide` (live): a simple guide to eating for strength on a family's schedule.
- `group-chat` (live): a private chat where clients encourage each other.
- `progress-review` (building): a monthly review that shows each client what they have gained, shipping in version 1.1.
- `in-person-workshops` (proposed): quarterly Saturday workshops in Columbus, waiting on the open decision `in-person-workshops`.

## Rules the product never breaks

The requirements in `foundation/requirements/`: a program never asks more than three hours a week (`three-hours`), a missed week never resets progress (`missed-week`), every client completes the health questionnaire before the first session (`health-intake`), and every weekly check-in is answered within 24 hours (`reply-24h`).

## How it is delivered

Two processes in `capabilities/processes/`: client onboarding and the weekly check-in. The coaching team (`operations/teams/coaching.json`) runs both.
