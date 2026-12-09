// Tests NaiveProcess, the process service (the debt program's V2 lever): the Node layer really starts a process
// and reads its status, output and error output; stdin, the working directory, the environment and a shell are
// passed through; a program that does not exist is a CannotRun and not a throw; a hosted run is refused by the
// layer with no process started; the stand-in records what was asked and answers from its script; and a venture
// runtime takes it as an override.
import assert from "node:assert/strict";
import { Effect, Layer } from "effect";
import { fakeProcess, NaiveProcess, NaiveProcessLive, ProcessFake, type ProcessRun, runProcess } from "./process.ts";
import { Hosted, Laptop } from "./host-runtime.ts";
import { ventureRuntime } from "./runtime.ts";
import { CannotRun, Refused } from "./errors.ts";

const results: [string, boolean][] = [];
const test = async (name: string, fn: () => void | Promise<void>) => {
  try { await fn(); results.push([name, true]); } catch (e) { results.push([name, false]); console.error(name, e); }
};

/** The live service over a laptop host, which is what a laptop run gets. */
const live = Layer.provide(NaiveProcessLive, Laptop);
const onLaptop = <A, E>(effect: Effect.Effect<A, E, "naive/NaiveProcess">): Promise<A> => Effect.runPromise(Effect.provide(effect, live));

await test("a process runs and its status and output come back", async () => {
  const r = await onLaptop(runProcess({ feature: "a test", command: process.execPath, args: ["-e", "process.stdout.write('out'); process.stderr.write('err'); process.exit(3)"] }));
  assert.deepEqual(r, { status: 3, stdout: "out", stderr: "err" });
});

await test("standard input reaches the child and is then closed", async () => {
  const r = await onLaptop(runProcess({
    feature: "a test",
    command: process.execPath,
    args: ["-e", "let s=''; process.stdin.on('data', (d) => s += d); process.stdin.on('end', () => process.stdout.write(s.toUpperCase()))"],
    input: "hello",
  }));
  assert.deepEqual(r, { status: 0, stdout: "HELLO", stderr: "" });
});

await test("the working directory and the environment are passed through, and the child keeps this process's own", async () => {
  process.env.NAIVE_PROCESS_TEST_OUTER = "outer";
  const r = await onLaptop(runProcess({
    feature: "a test",
    command: process.execPath,
    args: ["-e", "process.stdout.write(process.cwd() + ' ' + process.env.NAIVE_PROCESS_TEST + ' ' + process.env.NAIVE_PROCESS_TEST_OUTER)"],
    cwd: "/",
    env: { NAIVE_PROCESS_TEST: "given" },
  }));
  delete process.env.NAIVE_PROCESS_TEST_OUTER;
  assert.equal(r.stdout, "/ given outer");
});

await test("replaceEnv gives the child only what it was given", async () => {
  process.env.NAIVE_PROCESS_TEST_OUTER = "outer";
  const r = await onLaptop(runProcess({
    feature: "a test",
    command: process.execPath,
    args: ["-e", "process.stdout.write(String(process.env.NAIVE_PROCESS_TEST_OUTER))"],
    env: {},
    replaceEnv: true,
  }));
  delete process.env.NAIVE_PROCESS_TEST_OUTER;
  assert.equal(r.stdout, "undefined");
});

await test("a shell runs the command as a script", async () => {
  const r = await onLaptop(runProcess({ feature: "a test", command: "echo one && echo two", shell: "/bin/sh" }));
  assert.equal(r.stdout, "one\ntwo\n");
});

await test("a long answer is not truncated: there is no maxBuffer", async () => {
  const r = await onLaptop(runProcess({ feature: "a test", command: process.execPath, args: ["-e", "process.stdout.write('x'.repeat(2_000_000))"] }));
  assert.equal(r.stdout.length, 2_000_000);
});

await test("a program that does not exist fails with CannotRun naming the feature, and does not throw", async () => {
  const e = await onLaptop(Effect.flip(runProcess({ feature: "the judge", command: "naive-no-such-program-12345" })));
  assert.ok(e instanceof CannotRun, `${String(e)} is not a CannotRun`);
  assert.match(e.message, /^the judge: naive-no-such-program-12345 did not start/);
});

await test("a signal that kills the child gives status null, as spawnSync reported it", async () => {
  const r = await onLaptop(runProcess({ feature: "a test", command: process.execPath, args: ["-e", "process.kill(process.pid, 'SIGTERM')"] }));
  assert.equal(r.status, null);
});

await test("hosted, the layer refuses every run and starts nothing", async () => {
  const e = await Effect.runPromise(Effect.provide(Effect.flip(runProcess({ feature: "the judge", command: process.execPath, args: ["-e", "process.exit(0)"] })), Layer.provide(NaiveProcessLive, Hosted())));
  assert.ok(e instanceof Refused, `${String(e)} is not a Refused`);
  assert.equal(e.rule, "hosted");
  assert.match(e.message, /^the judge is refused in hosted mode \(NAIVE_RUNTIME=hosted\)/);
  assert.match(String(e.hint), /registerHook/);
});

await test("the stand-in records every run and answers from its script", async () => {
  const p = fakeProcess((spec) => ({ status: spec.args?.[0] === "fail" ? 1 : 0, stdout: `ran ${spec.command}`, stderr: "" }));
  const out = await Effect.runPromise(Effect.provide(Effect.gen(function* () {
    return [yield* runProcess({ feature: "a test", command: "one" }), yield* runProcess({ feature: "a test", command: "two", args: ["fail"] })];
  }), Layer.succeed(NaiveProcess, p)));
  assert.deepEqual(out.map((r) => [r.status, r.stdout]), [[0, "ran one"], [1, "ran two"]]);
  assert.deepEqual(p.calls.map((c: ProcessRun) => c.command), ["one", "two"]);
});

await test("the stand-in scripts a process that does not start", async () => {
  const e = await Effect.runPromise(Effect.provide(Effect.flip(runProcess({ feature: "a test", command: "gone" })), ProcessFake(() => ({ cannotRun: "ENOENT" }))));
  assert.ok(e instanceof CannotRun);
  assert.match(e.message, /a test: gone did not start: ENOENT/);
});

await test("the stand-in with no script answers exit 0 and nothing printed", async () => {
  const r = await Effect.runPromise(Effect.provide(runProcess({ feature: "a test", command: "anything" }), ProcessFake()));
  assert.deepEqual(r, { status: 0, stdout: "", stderr: "" });
});

await test("a venture runtime provides the service, and takes a stand-in as an override", async () => {
  const rt = ventureRuntime("/v", { process: ProcessFake(() => ({ status: 0, stdout: "faked", stderr: "" })) });
  assert.equal((await rt.runPromise(runProcess({ feature: "a test", command: "anything" }))).stdout, "faked");
  await rt.dispose();
  const real = ventureRuntime("/v");
  assert.equal((await real.runPromise(runProcess({ feature: "a test", command: process.execPath, args: ["-e", "process.stdout.write('real')"] }))).stdout, "real");
  await real.dispose();
});

for (const [name, ok] of results) console.log(`${ok ? "pass" : "FAIL"}  ${name}`);
if (results.some(([, ok]) => !ok)) process.exit(1);
console.log("all passed");
