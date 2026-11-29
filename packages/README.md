# packages

Up: [repository](../README.md)

## What this is

The two products this repository ships (EE-118): Naive, the venture development framework, and create-venture, the generator that starts a workspace and a venture on it, as `create-next-app` does for Next.js. The root `package.json` is still the installable `naive-framework` package, because a git dependency installs the repository root. Its `exports` and its `naive` and `mentura` bins point at `dist/`, the compiled copy that `node scripts/build.ts` writes from the files here (EE-159), so an installed Naive runs JavaScript and needs no loader.

## Where things are

| Path | Holds |
|---|---|
| [`create-venture/`](./create-venture/README.md) | The generator: `npx create-venture`, a workspace and a first venture. |
| [`naive/`](./naive/README.md) | The framework: its code, Lean proofs, venture package library, venture template and tests. |

## Not built

- Neither folder is an npm workspace package. `packages/naive/` has no `package.json` of its own: publishing from it waits for a registry name.
