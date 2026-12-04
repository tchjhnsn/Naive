# naive

Up: [packages](../README.md)

## What this is

The whole box: the node kinds of a business's graph, the lifecycles on them, the one write path into them and the surfaces that read them.

Naive, the venture development framework (EE-024, EE-118). Naive is to a venture what Next.js is to an app: the conventions, the record types, the router and the CLI, MCP server and local API over it, and the checks. A real venture is an instance of the template here and lives in its tenant's own store, outside this repository.

The code is in [`src/`](./src/README.md), in units that import in one direction. Inside it, `functions/` holds one module per function of a venture, `phases/` one per lifecycle phase, `roles/` the role library, and `interfaces/` the CLI, the MCP server, the local API, the harness adapters and the skills.

## Where things are

| Path | Holds |
|---|---|
| [`evals/`](./evals/README.md) | Public eval files: a canary and items, with held-out items kept out of the exemplars (EE-198). |
| [`exemplars/`](./exemplars/README.md) | Public synthetic exemplars made from public inputs (EE-198). Gold exemplars are not here. |
| [`founder-templates/`](./founder-templates/README.md) | Public founder templates: placeholders, ranges and labelled examples (EE-198). |
| [`lean/`](./lean/README.md) | The Lean proofs the term engine cites (EE-095). |
| [`library/`](./library/README.md) | The venture packages a venture can adopt (EE-070, EE-071). |
| [`src/`](./src/README.md) | The code, in units ordered by the dependency rules. |
| [`template/`](./template/README.md) | The files a new venture starts from: governance defaults, `src/<function>/` and `public/`. |
| [`test/`](./test/README.md) | Verification fixtures, benchmarks and evals the tests read. |

## Run and test

- `node test.ts` at the repository root runs every test and check here.
- `node scripts/dependency-rules.ts` checks that the units in `src/` import in one direction.
- `node packages/naive/src/checks/check-types.ts` (`npm run typecheck`) type-checks every file with `tsc`.
- `node scripts/build.ts` (`npm run build`) writes `dist/`, the compiled copy an installed Naive runs (EE-159).
- `cd packages/naive/lean && lake build` builds the proofs. See [`lean/`](./lean/README.md).

## How it connects

- The CLI, the MCP server and the local API all call the router in [`src/router/`](./src/router/README.md), so every write meets the same schema, gate and provenance.
- An app installs this as `naive-framework` and imports it by subpath (`naive-framework/src/router/router.ts`), never by relative path.
