// The router as a port (EE-125, and the layer rule in AGENTS.md: to fix a wrong-way import, the lower layer offers a
// port and the higher layer registers with it). A program in the engine may not import the router, because the router
// imports the engine and the two would be a cycle (`node scripts/dependency-rules.ts`). Naive's own reasoning loop
// (packages/naive/src/engine/agents/loop.ts) must still call every tool through the router, so every write it makes
// meets the gate and provenance. So the router registers itself here when it loads, and the loop asks for it.
//
//   // packages/naive/src/router/router.ts, at the end of the module
//   useRouter(callEffect);
//
//   // a program in the engine
//   const call = theRouter();
//   if (!call) return yield* new CannotRun({ message: NO_ROUTER });
//
// A process that never loads the router answers null, which fails closed: the caller says so and writes nothing.
// Nothing here calls a route, holds a venture or keeps state beyond the one registration.
//
// Not built: the port carries one call and no reads of the route table, so a program that needs the table imports
// packages/naive/src/records/routes/routes.ts, which is a unit the engine may import.

import type { Effect } from "effect";
import type { NaiveError } from "./errors.ts";
import type { VentureServices } from "./runtime.ts";

/** What a router call is given. The fields `callEffect` takes that a program below the router needs. */
export interface RouterArgs {
  readonly venture?: string;
  readonly workspace?: string;
  readonly route: string;
  readonly action: string;
  readonly input?: unknown;
  readonly actor?: string;
  readonly actor_id?: string;
  readonly via?: string;
  /** Who is writing and under which session, which is what gathers a step's evidence (EE-227). */
  readonly provenance?: { readonly agent?: { readonly id?: string; readonly session?: string } };
}
/** What a router action answers: ok, and the result or an error. The router's own `Answer` is this and more. */
export interface RouterAnswer {
  readonly ok: boolean;
  readonly error?: string;
  readonly result?: unknown;
}
/** The port: one action on one route, as an Effect on the venture's services. */
export type RouterCall = (_args: RouterArgs) => Effect.Effect<RouterAnswer, NaiveError, VentureServices>;

/** What to say when no router is loaded. Named once, because the loop and the runner both say it. */
export const NO_ROUTER = "the router is not loaded in this process, so a tool call has nowhere to go: run this where the router is loaded (the CLI, the MCP server, the HTTP API, or a host that calls useRouter)";

let registered: RouterCall | null = null;

/** The router registers itself when it loads. Called once, by packages/naive/src/router/router.ts. */
export const useRouter = (call: RouterCall): void => { registered = call; };

/** The registered router call, or null when this process never loaded the router. */
export const theRouter = (): RouterCall | null => registered;
