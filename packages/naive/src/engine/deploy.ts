// The deploy port (EE-025, ports and adapters): where a channel's built bytes go, and what the host serves back.
// Publishing used to stop at the manifest: a person approved, the manifest said live, and nothing went anywhere. A
// channel now names a deploy target in governance/publication-policy.json, and publishing hands the decided bytes to
// this port, then asks it what the host serves, and only an exact sha256 match is live (LiveIsServed, the TLC-checked
// model docs/design/models/publish/Publish.tla).
//
//   { "adapter": "folder", "path": "../site-root", "file": "index.md" }
//       Writes the bytes into a folder a web server, a bucket mount or a pages checkout serves. The path is relative
//       to the business folder or absolute. What it serves is read back from the same file.
//   { "adapter": "http", "url": "https://host.example/page", "token_env": "SITE_DEPLOY_TOKEN" }
//       PUTs the bytes to the URL, with a bearer token read from the environment variable named (never the value),
//       then GETs the URL and hashes what comes back.
//
// Naive names no vendor: a host is a folder or a URL. The port is a service, so a test provides a stand-in host
// that can fail quietly, the model's HostFailsQuietly. Not built: a deploy that runs a command (a vendor's CLI),
// which waits on the process service (effect/process with a spawner layer, debt program V2); and a hosted deploy,
// whose host hook does not exist yet, so a hosted run refuses both adapters.

import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { Context, Data, Effect, Layer } from "effect";
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http";
import { isHosted } from "../core/runtime.ts";

/** Where one channel deploys. Names a folder or a URL, and an environment variable by name; never a secret. */
export type DeployTarget =
  | { readonly adapter: "folder"; readonly path: string; readonly file?: string }
  | { readonly adapter: "http"; readonly url: string; readonly token_env?: string };

/** A deploy or a read-back that could not run. `served` is not this: a host that answers with other bytes is a failed check, not an error. */
export class DeployFailed extends Data.TaggedError("DeployFailed")<{ readonly channel: string; readonly message: string; readonly cause?: unknown }> {}

export interface DeployInput { readonly dir: string; readonly channel: string; readonly target: DeployTarget; readonly bytes: Uint8Array; readonly name: string }
export interface Deployed { readonly location: string; readonly url: string | null }

export class Deployer extends Context.Service<Deployer, {
  /** Puts the bytes on the host. Returning says only that the host took the call, never that it serves them. */
  deploy(input: DeployInput): Effect.Effect<Deployed, DeployFailed>;
  /** The sha256 of what the host serves for this target now, or null when it serves nothing there. */
  served(input: Omit<DeployInput, "bytes">): Effect.Effect<string | null, DeployFailed>;
}>()("naive/engine/Deployer") {
  /** The adapters this module ships, the HTTP one over fetch. */
  static readonly layer = Layer.effect(Deployer, Effect.gen(function* () {
    const client = (yield* HttpClient.HttpClient).pipe(HttpClient.filterStatusOk);
    const hostedRefusal = (channel: string) => new DeployFailed({ channel, message: "a hosted run reaches nothing outside the tenant, and no deploy host hook exists yet (not built)" });
    const folderFile = (input: Omit<DeployInput, "bytes">, t: Extract<DeployTarget, { adapter: "folder" }>) =>
      join(isAbsolute(t.path) ? t.path : resolve(input.dir, t.path), t.file ?? input.name);
    const fail = (channel: string, what: string) => (cause: unknown) => new DeployFailed({ channel, message: `${what}: ${cause instanceof Error ? cause.message : String(cause)}`, cause });

    const deploy = Effect.fn("Deployer.deploy")(function* (input: DeployInput) {
      if (isHosted()) return yield* hostedRefusal(input.channel);
      const t = input.target;
      if (t.adapter === "folder") {
        const file = folderFile(input, t);
        yield* Effect.tryPromise({ try: () => mkdir(dirname(file), { recursive: true }).then(() => writeFile(file, input.bytes)), catch: fail(input.channel, `cannot write ${file}`) });
        return { location: file, url: null };
      }
      const token = t.token_env ? process.env[t.token_env] : undefined;
      if (t.token_env && !token) return yield* new DeployFailed({ channel: input.channel, message: `the environment variable ${t.token_env} the channel names holds no token` });
      const request = HttpClientRequest.put(t.url).pipe(
        HttpClientRequest.bodyUint8Array(input.bytes, "application/octet-stream"),
        token ? HttpClientRequest.bearerToken(token) : (r) => r,
      );
      yield* client.execute(request).pipe(Effect.mapError(fail(input.channel, `PUT ${t.url} failed`)));
      return { location: t.url, url: t.url };
    });

    const served = Effect.fn("Deployer.served")(function* (input: Omit<DeployInput, "bytes">) {
      if (isHosted()) return yield* hostedRefusal(input.channel);
      const t = input.target;
      if (t.adapter === "folder") {
        const file = folderFile(input, t);
        const bytes = yield* Effect.tryPromise({ try: () => readFile(file).catch((e: NodeJS.ErrnoException) => (e.code === "ENOENT" ? null : Promise.reject(e))), catch: fail(input.channel, `cannot read ${file}`) });
        return bytes === null ? null : sha256(bytes);
      }
      const response = yield* client.get(t.url).pipe(Effect.mapError(fail(input.channel, `GET ${t.url} failed`)));
      const body = yield* response.arrayBuffer.pipe(Effect.mapError(fail(input.channel, `reading ${t.url} failed`)));
      return sha256(new Uint8Array(body));
    });

    return Deployer.of({ deploy, served });
  })).pipe(Layer.provide(FetchHttpClient.layer));
}

export const sha256 = (bytes: Uint8Array | string): string => createHash("sha256").update(bytes).digest("hex");

/** A deploy target as a channel names it, or null with no target. The bytes are untrusted, so this parses them. */
export function targetOf(channel: { deploy?: unknown }): DeployTarget | null {
  const d = channel.deploy;
  if (d === null || typeof d !== "object") return null;
  const r = d as Record<string, unknown>;
  if (r["adapter"] === "folder" && typeof r["path"] === "string") return { adapter: "folder", path: r["path"], ...(typeof r["file"] === "string" ? { file: r["file"] } : {}) };
  if (r["adapter"] === "http" && typeof r["url"] === "string") return { adapter: "http", url: r["url"], ...(typeof r["token_env"] === "string" ? { token_env: r["token_env"] } : {}) };
  return null;
}

/** The verdict LiveIsServed rests on: code compares, nothing else decides. Pure. */
export const servesTarget = (served: string | null, target: string): boolean => served === target;
