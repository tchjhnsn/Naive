# test

Up: [naive](../README.md)

## What this is

Fixtures and data the tests read: the verification cases for the lints and playbooks, the golden benchmarks and the evals.

## Where things are

| Path | Holds |
|---|---|
| [`benchmarks/`](./benchmarks) | Golden decision benchmarks, Jev against a reasoning model. |
| [`evals/`](./evals) | The eval definitions the harness runs. |
| [`verification/`](./verification) | One folder of cases per lint and playbook. |
| [`verification/element-graph-3.5.1.6.json`](./verification/element-graph-3.5.1.6.json) | The committed output of `naive graph --element 3.5.1.6 --json` (EE-302), including the anatomy neighbours. `node packages/naive/src/engine/element-graph-test.ts` matches it. |
