// The file system connector (EE-037): a folder, inside a git repository or not. It is the default
// source: a venture without a source map keeps every record in its own folder, through this.
//
//   root     the folder (absolute)
//   writes   direct (default) or none
//   venture  true when the root is a venture folder: listing stops at a nested venture (it has
//            its own records) and skips the venture's private _ folders, as the router always has
//
// version is the git blob SHA-1 of the content. When the file is committed and unchanged, read
// also gives the last commit that touched it.
//
// A write with `base` or `append` holds a lock file beside the item (.<name>.lock, skipped by
// list) while it compares and writes, so two processes cannot both pass the check. A lock older
// than LOCK_STALE_MS is taken to be left by a process that died, and is removed.

// The connector is written as Effects over VentureFs (EE-125). effectConnector(options) is the whole of it, total:
// the connector whose five methods return Effects, or the Refused its options earn. connectEffects(options) is that
// as an Effect, for code that composes them, and connect(options) is the same connector with each method run as a
// Promise, the contract every caller and app uses. The five runs in connect are that one boundary: the contract is
// an object of Promise methods whatever module makes it, and the registry loads this connector by module path like
// an app's, so the shape cannot be Effects until the contract itself is, which is a change to what an app
// implements (EE-037, EE-041) and not this module's to make.

import { basename, dirname, join } from "node:path";
import { Effect } from "effect";
import { blobSha, checkWriteEffect, isText, matches, safePathEffect, type Connector, type Item, type Listed, type WriteOptions } from "./contract.ts";
import { Refused, type NaiveError } from "../../core/effect/errors.ts";
import { VentureFs } from "../../core/effect/fs.ts";
import { runPromise } from "../../core/effect/run.ts";
import { layoutOf, logicalFiles, ventureFile } from "../../core/venture-paths.ts";
import { git as runGit } from "../../core/runtime.ts";

/** The filesystem connector with Effect methods. Each needs VentureFs and fails with a tagged error. */
export type EffectConnector = {
  id: string; kind: "filesystem"; writes: string; root: string;
  list: (prefix?: string) => Effect.Effect<Listed[], NaiveError, "naive/VentureFs">;
  read: (p: string) => Effect.Effect<Item | null, NaiveError, "naive/VentureFs">;
  version: (p: string) => Effect.Effect<string | null, NaiveError, "naive/VentureFs">;
  search: (query: string, opts?: { limit?: number }) => Effect.Effect<Listed[], NaiveError, "naive/VentureFs">;
  write: (p: string, content: string | Buffer, opts?: WriteOptions) => Effect.Effect<Listed, NaiveError, "naive/VentureFs">;
};
/**
 * The filesystem connector as the contract has it, with its kind and root. `writes` is the option as given, so a
 * value the contract does not know fails conformance where the connector is connected, as it always has.
 */
export type FilesystemConnector = Omit<Connector, "writes"> & { kind: "filesystem"; writes: string; root: string };
/** What connect takes: the source id, its folder, how it writes, and whether the folder is a venture. */
export type FilesystemOptions = { id?: string; root?: string; writes?: string; venture?: boolean };

const SKIP = new Set(["node_modules"]);
const LOCK_STALE_MS = 30_000;
const LOCK_TRIES = 200;

/** Runs an Effect while holding an exclusive lock file for the item f it writes. */
const withLock = Effect.fnUntraced(function*<A, E>(f: string, use: Effect.Effect<A, E, "naive/VentureFs">): Effect.fn.Return<A, E | NaiveError, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const lock = join(dirname(f), `.${basename(f)}.lock`);
  for (let i = 0; ; i++) {
    if (yield* fs.createExclusive(lock)) break;
    const st = yield* fs.stat(lock);
    if (!st) continue;
    if (Date.now() - st.mtimeMs > LOCK_STALE_MS) { yield* fs.remove(lock); continue; }
    if (i >= LOCK_TRIES) return yield* Effect.fail(new Refused({ rule: "locked", message: `${f} is locked by another writer` }));
    yield* Effect.sleep("10 millis");
  }
  return yield* Effect.ensuring(use, Effect.ignore(fs.remove(lock)));
});

/**
 * The connector its options describe, or the Refused they earn. Total: it builds the five Effects and runs none of
 * them, so the only file it touches is through `layoutOf`, core's plain reader of a business's layout. Both shapes
 * below answer from this one, which is why neither has to run an Effect to say the options are wrong.
 */
const effectConnector = ({ id = "venture", root, writes = "direct", venture = false }: FilesystemOptions = {}): EffectConnector | Refused => {
  if (!root) return new Refused({ rule: "filesystem-options", message: "the filesystem connector needs a root folder" });
  if (writes === "pull-request") return new Refused({ rule: "filesystem-options", message: "the filesystem connector writes direct or none" });
  const top = root;

  const walk = Effect.fnUntraced(function* (d: string, rel: string = ""): Effect.fn.Return<string[], NaiveError, "naive/VentureFs"> {
    const fs = yield* VentureFs;
    if (!(yield* fs.exists(d))) return [];
    const out: string[] = [];
    for (const name of yield* fs.list(d)) {
      if (name.startsWith(".") || SKIP.has(name)) continue;
      const r = rel ? `${rel}/${name}` : name;
      const st = yield* fs.stat(join(d, name));
      if (!st) continue;
      if (st.isDirectory) {
        if (venture && ((yield* fs.exists(join(d, name, "venture.json"))) || (!rel && name.startsWith("_")))) continue;
        out.push(...(yield* walk(join(d, name), r)));
      } else out.push(r);
    }
    return out;
  });
  // A venture in the structured layout (EE-086) keeps its records in knowledge/ and meta/: read and write them
  // by their logical paths, and list them that way, so routes never see the layout.
  const structured = venture && layoutOf(top) !== "flat"; // structured (EE-086) or src (EE-118 step 8)
  const file = (p: string) => Effect.map(safePathEffect(p), (safe) => (structured ? ventureFile(top, safe) : join(top, safe)));
  const listed = (): Effect.Effect<string[], NaiveError, "naive/VentureFs"> => structured
    ? Effect.sync(() => logicalFiles(top).filter((r) => !r.split("/").some((s) => s.startsWith(".")) && !r.startsWith("_") && !r.startsWith("node_modules/")))
    : walk(top);
  const git = (...args: string[]) => runGit("reading a record's last commit", ["-C", top, ...args], { encoding: "utf8" });
  const lastCommit = (p: string, content: string) => Effect.sync(() => {
    const tracked = git("ls-files", "-s", "--", p);
    if (tracked.status !== 0 || !tracked.stdout) return null;
    if (String(tracked.stdout).split(/\s+/)[1] !== blobSha(content) || git("diff", "--quiet", "HEAD", "--", p).status !== 0) return null;
    return String(git("log", "-1", "--format=%H", "--", p).stdout).trim() || null;
  });
  /** The file's bytes when it is a file, else null. */
  const bytesOf = Effect.fnUntraced(function* (f: string) {
    const fs = yield* VentureFs;
    const st = yield* fs.stat(f);
    return st && !st.isDirectory ? yield* fs.readBytes(f) : null;
  });

  const c: EffectConnector = {
    id, kind: "filesystem", writes, root: top,
    list: Effect.fnUntraced(function* (prefix = "") {
      const fs = yield* VentureFs;
      const pre = prefix ? yield* safePathEffect(prefix) : "";
      const paths = (yield* listed()).filter((p) => !pre || p === pre || p.startsWith(`${pre}/`)).sort();
      const out: Listed[] = [];
      for (const path of paths) out.push({ path, version: blobSha(yield* fs.readBytes(yield* file(path))) });
      return out;
    }),
    read: Effect.fnUntraced(function* (p) {
      // One read: the version is the hash of exactly the content returned, even while another process appends.
      const bytes = yield* bytesOf(yield* file(p));
      if (!bytes) return null;
      const path = yield* safePathEffect(p);
      const content = bytes.toString("utf8");
      const commit = yield* lastCommit(path, content);
      return { path, content, version: blobSha(bytes), ...(commit ? { commit } : {}) };
    }),
    version: Effect.fnUntraced(function* (p) {
      const bytes = yield* bytesOf(yield* file(p));
      return bytes ? blobSha(bytes) : null;
    }),
    search: Effect.fnUntraced(function* (query, { limit = 50 } = {}) {
      const fs = yield* VentureFs;
      const out: Listed[] = [];
      for (const path of (yield* listed()).sort()) {
        if (out.length >= limit) break;
        const content = yield* fs.readText(yield* file(path));
        if (isText(path, content) && matches(`${path}\n${content}`, query)) out.push({ path, version: blobSha(content) });
      }
      return out;
    }),
    write: Effect.fnUntraced(function* (p, content, opts = {}) {
      if (writes === "none") return yield* Effect.fail(new Refused({ rule: "read-only", message: `${id} is read-only` }));
      const fs = yield* VentureFs;
      const f = yield* file(p);
      const path = yield* safePathEffect(p);
      const replace = Effect.gen(function* () {
        const tmp = `${f}.tmp-${process.pid}`;
        yield* fs.writeText(tmp, content);
        yield* fs.rename(tmp, f);
        return { path, version: blobSha(content) };
      });
      if (opts.base === undefined && !opts.append) return yield* replace;
      return yield* withLock(f, Effect.gen(function* () {
        const stored = yield* bytesOf(f);
        yield* checkWriteEffect(path, stored ? blobSha(stored) : null, stored ? stored.toString("utf8") : null, content, opts);
        if (!opts.append) return yield* replace;
        yield* fs.append(f, content);
        return { path, version: blobSha(yield* fs.readBytes(f)) };
      }));
    }),
  };
  return c;
};

/** The filesystem connector, its methods written as Effects. */
export const connectEffects = (opts: FilesystemOptions = {}): Effect.Effect<EffectConnector, Refused> => Effect.suspend((): Effect.Effect<EffectConnector, Refused> => {
  const c = effectConnector(opts);
  return c instanceof Refused ? Effect.fail(c) : Effect.succeed(c);
});

/**
 * The filesystem connector as the contract has it: each method returns a Promise, because that is the shape every
 * connector gives, whichever module made it, and the registry loads this one by module path like any other. The
 * five runs here are that boundary and nothing else; options it refuses throw the same Refused as the Effect.
 */
export function connect(opts: FilesystemOptions = {}): FilesystemConnector {
  const c = effectConnector(opts);
  if (c instanceof Refused) throw c;
  return {
    id: c.id, kind: c.kind, writes: c.writes, root: c.root,
    list: (prefix) => runPromise(c.list(prefix)),
    read: (p) => runPromise(c.read(p)),
    version: (p) => runPromise(c.version(p)),
    search: (query, o) => runPromise(c.search(query, o)),
    write: (p, content, o) => runPromise(c.write(p, content, o)),
  };
}
