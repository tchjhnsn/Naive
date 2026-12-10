// The QuickJS realm: runs a batch of recipe calls in QuickJS compiled to WebAssembly, inside the sandbox child.
// The child (sandbox-child.ts) imports this file by the URL the host puts in the job, under a read grant to this
// file and the three QuickJS packages alone, so nothing else on disk is readable. Design: everything-ecosystem
// docs/design/AUTORESEARCH_RECORDS_2026-11-06.md, "The sandbox (Naive)".
//
// The recipe runs inside the wasm instance's linear memory. The realm is given no host function: values cross
// only as strings set on the global object before the script runs and the one string the script returns. Each
// call gets its own QuickJS runtime and context, with a memory limit, a stack limit and an interrupt handler that
// stops the call at its time limit, and both are freed when the call ends. One wasm instance serves a batch; a
// call that breaks the instance (a trap) makes the next call load a fresh one.
//
// The prelude the host sends (sandbox.ts PRELUDE) runs after NO_CODE_GENERATION, so the clock, randomness and the
// removed globals are the same in both realms. QuickJS has no switch for string code generation, so
// NO_CODE_GENERATION replaces the four function constructors with ones that throw what V8 throws.
//
// This file is plain code with no Effect: the child has no read grant to the effect package. The host's run of a
// realm is the Effect program (sandbox.ts). Imports nothing in the repository.

import { newQuickJSWASMModuleFromVariant } from "quickjs-emscripten-core";
import type { DisposableFail, DisposableSuccess, QuickJSContext, QuickJSHandle, QuickJSSyncVariant, QuickJSWASMModule } from "quickjs-emscripten-core";
import * as variantModule from "@jitl/quickjs-wasmfile-release-sync";

export type RealmCall = { input: string; knobs: string; mode: "run" | "exports" };
export type RealmJob = { prelude: string; script: string; callMs: number; memoryMb: number; calls: RealmCall[] };
export type RealmResult = { ok: true; value: string } | { ok: false; reason: string };

/** QuickJS's own stack limit for one call. Without it deep recursion overflows the wasm stack and traps the
 *  instance; with it the recipe gets an InternalError it can see. 512 KiB is below the instance's stack. */
export const STACK_BYTES = 512 * 1024;

/** Runs first in every context: the four function constructors throw, as V8 does with string code generation off. */
export const NO_CODE_GENERATION = `"use strict";
(() => {
  const define = Object.defineProperty, proto = Object.getPrototypeOf;
  const refuse = (p) => {
    const f = function () { throw new EvalError("Code generation from strings disallowed for this context"); };
    define(f, "prototype", { value: p, writable: false, enumerable: false, configurable: false });
    define(p, "constructor", { value: f, writable: true, enumerable: false, configurable: true });
    return f;
  };
  define(globalThis, "Function", { value: refuse(Function.prototype), writable: true, enumerable: false, configurable: true });
  for (const f of [async function () {}, function* () {}, async function* () {}]) refuse(proto(f));
})();
`;

// Under nodenext the package's CommonJS types make its default export a namespace; Node's ESM entry gives the
// variant itself as the default. Reading `default` once, and once more when it is still the namespace, covers both.
const variant = ((m: unknown): QuickJSSyncVariant => {
  const inner = (m as { default?: unknown }).default ?? m;
  return ((inner as { default?: unknown }).default ?? inner) as QuickJSSyncVariant;
})(variantModule);

const load = (): Promise<QuickJSWASMModule> => newQuickJSWASMModuleFromVariant(variant);

type Evaluated = DisposableSuccess<QuickJSHandle> | DisposableFail<QuickJSHandle>;
const failed = (r: Evaluated): r is DisposableFail<QuickJSHandle> => r.error !== undefined;

/** Reads `name: message` from an error the engine raised, never its stack. Anything else gets a fixed reason. */
const describe = (ctx: QuickJSContext, error: QuickJSHandle): string => {
  const text = (key: string): string | null => {
    const h = ctx.getProp(error, key);
    try { return ctx.typeof(h) === "string" ? ctx.getString(h) : null; } finally { h.dispose(); }
  };
  try {
    const name = text("name"), message = text("message");
    if (message !== null) return `${name ? `${name}: ` : ""}${message}`.slice(0, 500);
  } catch { /* the error could not be read */ }
  return "the realm threw a value that is not a host error";
};

/** One call in a fresh runtime and context. `broken` says the instance trapped and must not be used again. */
export function runCall(mod: QuickJSWASMModule, job: RealmJob, call: RealmCall): { result: RealmResult; broken: boolean } {
  let rt: ReturnType<QuickJSWASMModule["newRuntime"]> | null = null;
  let ctx: QuickJSContext | null = null;
  let late = false;
  const deadline = performance.now() + job.callMs;
  const timeout: RealmResult = { ok: false, reason: `Script execution timed out after ${job.callMs}ms` };
  try {
    rt = mod.newRuntime();
    rt.setMemoryLimit(job.memoryMb * 1024 * 1024);
    rt.setMaxStackSize(STACK_BYTES);
    rt.setInterruptHandler(() => (late ||= performance.now() > deadline));
    ctx = rt.newContext();
    const c = ctx;
    const evaluate = (code: string, filename: string): RealmResult => {
      const r: Evaluated = c.evalCode(code, filename);
      if (failed(r)) {
        const why = describe(c, r.error);
        r.error.dispose();
        return { ok: false, reason: filename === "recipe.ts" && why.startsWith("SyntaxError") ? `the recipe does not compile: ${why}` : why };
      }
      const value = c.typeof(r.value) === "string" ? c.getString(r.value) : null;
      r.value.dispose();
      return value === null ? { ok: false, reason: "the realm returned something other than a string" } : { ok: true, value };
    };
    for (const [code, name] of [[NO_CODE_GENERATION, "naive-realm.js"], [job.prelude, "naive-prelude.js"]] as const) {
      const r: Evaluated = c.evalCode(code, name);
      if (failed(r)) { const why = describe(c, r.error); r.error.dispose(); return { result: late ? timeout : { ok: false, reason: why }, broken: false }; }
      r.value.dispose();
    }
    for (const [key, value] of [["__naive_input", call.input], ["__naive_knobs", call.knobs], ["__naive_mode", call.mode]] as const) {
      const h = c.newString(value);
      c.setProp(c.global, key, h);
      h.dispose();
    }
    const result = evaluate(job.script, "recipe.ts");
    // Promise jobs run inside the same time limit, as the vm realm drains its microtasks. A job's own throw only
    // rejects its promise, so the result of the drain is not read; running past the limit is.
    const drained = rt.executePendingJobs();
    if (drained.error) drained.error.dispose();
    if (late) return { result: timeout, broken: false };
    if (result.ok && result.value.length > 500 && result.value.startsWith("err:")) return { result: { ok: true, value: result.value.slice(0, 504) }, broken: false };
    return { result, broken: false };
  } catch (e) {
    return { result: { ok: false, reason: `the QuickJS instance failed: ${e instanceof Error ? e.message : String(e)}`.slice(0, 500) }, broken: true };
  } finally {
    try { ctx?.dispose(); rt?.dispose(); } catch { /* a broken instance is dropped whole */ }
  }
}

/** Runs every call of a job in order, loading a fresh instance after one breaks. */
export const runBatch = (job: RealmJob): Promise<RealmResult[]> => {
  const results: RealmResult[] = [];
  const from = (mod: QuickJSWASMModule, i: number): Promise<RealmResult[]> => {
    for (let k = i; k < job.calls.length; k++) {
      const { result, broken } = runCall(mod, job, job.calls[k]);
      results.push(result);
      if (broken) return load().then((fresh) => from(fresh, k + 1));
    }
    return Promise.resolve(results);
  };
  return load().then((mod) => from(mod, 0));
};
