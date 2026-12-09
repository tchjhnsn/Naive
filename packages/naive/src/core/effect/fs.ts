// The file system as an Effect service (EE-125). Naive code that reads or writes files asks for
// VentureFs instead of importing node:fs, so a test can provide an in-memory one (MemoryFs) and a
// host can provide its own. NodeFs is the default, backed by node:fs.
import { Context, Effect, Layer, Predicate } from "effect";
import { appendFileSync, closeSync, existsSync, linkSync, mkdirSync, mkdtempSync, openSync, readdirSync, readFileSync, renameSync, rmdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { chmod, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { IoError, NotFound, ParseError } from "./errors.ts";

export type VentureFsShape = {
  readonly exists: (path: string) => Effect.Effect<boolean>;
  readonly readText: (path: string) => Effect.Effect<string, IoError | NotFound>;
  readonly writeText: (path: string, text: string | Buffer) => Effect.Effect<void, IoError>;
  /** Writes a secret: the file gets mode 0600 and a folder it creates mode 0700, so only its owner reads it. */
  readonly writePrivate: (path: string, text: string) => Effect.Effect<void, IoError>;
  readonly readBytes: (path: string) => Effect.Effect<Buffer, IoError | NotFound>;
  readonly append: (path: string, text: string | Buffer) => Effect.Effect<void, IoError>;
  readonly createExclusive: (path: string) => Effect.Effect<boolean, IoError>;
  readonly stat: (path: string) => Effect.Effect<{ ino: number; mtimeMs: number; isDirectory: boolean } | null>;
  readonly list: (dir: string) => Effect.Effect<string[], IoError>;
  /** The direct children of a folder with whether each is a folder, sorted by name. Empty when the folder is gone. */
  readonly listEntries: (dir: string) => Effect.Effect<{ name: string; isDirectory: boolean }[], IoError>;
  /** Every path under a folder, each relative to it, folders included, sorted. Empty when the folder is gone. */
  readonly listTree: (dir: string) => Effect.Effect<string[], IoError>;
  /** Makes a folder and every folder above it. Making one that is already there changes nothing. */
  readonly makeDirectory: (path: string) => Effect.Effect<void, IoError>;
  /** A new empty folder named after `prefix`, for work that must not touch the business. Its path is returned. */
  readonly makeTempDirectory: (prefix: string) => Effect.Effect<string, IoError>;
  readonly isDirectory: (path: string) => Effect.Effect<boolean>;
  readonly rename: (from: string, to: string) => Effect.Effect<void, IoError>;
  readonly remove: (path: string) => Effect.Effect<void, IoError>;
  /** Removes a folder only while it is empty, never what is inside it. False when it holds anything or is gone. */
  readonly removeEmptyDir: (path: string) => Effect.Effect<boolean>;
  readonly link: (from: string, to: string) => Effect.Effect<void, IoError>;
};

/** The file system service. Yield it inside Effect.gen: `const fs = yield* VentureFs`. */
export const VentureFs = Context.Service<"naive/VentureFs", VentureFsShape>("naive/VentureFs");

const io = (path: string, op: string) => (cause: unknown) => new IoError({ path, op, cause });

/** Makes a folder and every folder above it. The one place this module makes one. */
const ensureDir = (path: string): void => { mkdirSync(path, { recursive: true }); };

/** The direct children of a folder with whether each is a folder, sorted by name. The one place this module reads one. */
const entriesOf = (dir: string): { name: string; isDirectory: boolean }[] => (existsSync(dir)
  ? readdirSync(dir, { withFileTypes: true }).map((e) => ({ name: e.name, isDirectory: e.isDirectory() })).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
  : []);

/** Every path under a folder, each relative to it, folders included, sorted. */
const treeOf = (dir: string): string[] => entriesOf(dir)
  .flatMap((e) => (e.isDirectory ? [e.name, ...treeOf(join(dir, e.name)).map((p) => join(e.name, p))] : [e.name]))
  .sort();

export const nodeFs: VentureFsShape = {
  exists: (path) => Effect.sync(() => existsSync(path)),
  readText: (path) => Effect.suspend((): Effect.Effect<string, IoError | NotFound> => (existsSync(path)
    ? Effect.try({ try: () => readFileSync(path, "utf8"), catch: io(path, "read") })
    : Effect.fail(new NotFound({ what: "file", path })))),
  writeText: (path, text) => Effect.try({ try: () => { ensureDir(dirname(path)); writeFileSync(path, text); }, catch: io(path, "write") }),
  writePrivate: (path, text) => Effect.tryPromise({
    try: () => mkdir(dirname(path), { recursive: true, mode: 0o700 }).then(() => writeFile(path, text, { mode: 0o600 })).then(() => chmod(path, 0o600)),
    catch: io(path, "write"),
  }),
  readBytes: (path) => Effect.suspend((): Effect.Effect<Buffer, IoError | NotFound> => (existsSync(path)
    ? Effect.try({ try: () => readFileSync(path), catch: io(path, "read") })
    : Effect.fail(new NotFound({ what: "file", path })))),
  append: (path, text) => Effect.try({ try: () => { ensureDir(dirname(path)); appendFileSync(path, text); }, catch: io(path, "append") }),
  createExclusive: (path) => Effect.try({
    try: () => { ensureDir(dirname(path)); try { closeSync(openSync(path, "wx")); return true; } catch (e) { if (Predicate.hasProperty(e, "code") && e.code === "EEXIST") return false; throw e; } },
    catch: io(path, "create"),
  }),
  stat: (path) => Effect.sync(() => { try { const s = statSync(path); return { ino: s.ino, mtimeMs: s.mtimeMs, isDirectory: s.isDirectory() }; } catch { return null; } }),
  list: (dir) => Effect.try({ try: () => (existsSync(dir) ? readdirSync(dir).sort() : []), catch: io(dir, "list") }),
  listEntries: (dir) => Effect.try({ try: () => entriesOf(dir), catch: io(dir, "list") }),
  listTree: (dir) => Effect.try({ try: () => treeOf(dir), catch: io(dir, "list") }),
  makeDirectory: (path) => Effect.try({ try: () => ensureDir(path), catch: io(path, "create") }),
  makeTempDirectory: (prefix) => Effect.try({ try: () => mkdtempSync(join(tmpdir(), prefix)), catch: io(prefix, "create") }),
  isDirectory: (path) => Effect.sync(() => existsSync(path) && statSync(path).isDirectory()),
  rename: (from, to) => Effect.try({ try: () => { ensureDir(dirname(to)); renameSync(from, to); }, catch: io(from, "rename") }),
  remove: (path) => Effect.try({ try: () => rmSync(path, { recursive: true, force: true }), catch: io(path, "remove") }),
  removeEmptyDir: (path) => Effect.sync(() => { try { rmdirSync(path); return true; } catch { return false; } }),
  link: (from, to) => Effect.try({ try: () => linkSync(from, to), catch: io(from, "link") }),
};

export const NodeFs = Layer.succeed(VentureFs, nodeFs);

/** An in-memory file system for tests: paths are keys, folders are implied by prefixes. */
export const memoryFs = (files: Record<string, string> = {}): VentureFsShape & { files: Map<string, string> } => {
  const map = new Map(Object.entries(files));
  const mtimes = new Map<string, number>();
  let inode = 0;
  const inodes = new Map<string, number>();
  const touch = (path: string) => { mtimes.set(path, Date.now()); if (!inodes.has(path)) inodes.set(path, ++inode); };
  const under = (dir: string) => [...map.keys()].filter((k) => k.startsWith(dir.endsWith("/") ? dir : `${dir}/`));
  return {
    files: map,
    exists: (path) => Effect.sync(() => map.has(path) || under(path).length > 0),
    readText: (path) => Effect.suspend(() => { const t = map.get(path); return t === undefined ? Effect.fail(new NotFound({ what: "file", path })) : Effect.succeed(t); }),
    writeText: (path, text) => Effect.sync(() => { map.set(path, String(text)); touch(path); }),
    writePrivate: (path, text) => Effect.sync(() => { map.set(path, text); touch(path); }),
    readBytes: (path) => Effect.suspend(() => { const t = map.get(path); return t === undefined ? Effect.fail(new NotFound({ what: "file", path })) : Effect.succeed(Buffer.from(t, "utf8")); }),
    append: (path, text) => Effect.sync(() => { map.set(path, (map.get(path) ?? "") + String(text)); touch(path); }),
    createExclusive: (path) => Effect.sync(() => { if (map.has(path)) return false; map.set(path, ""); touch(path); return true; }),
    stat: (path) => Effect.sync(() => (map.has(path)
      ? { ino: inodes.get(path) ?? 0, mtimeMs: mtimes.get(path) ?? 0, isDirectory: false }
      : under(path).length > 0 ? { ino: 0, mtimeMs: 0, isDirectory: true } : null)),
    list: (dir) => Effect.sync(() => [...new Set(under(dir).map((k) => k.slice(dir.replace(/\/$/, "").length + 1).split("/")[0]))].sort()),
    listEntries: (dir) => Effect.sync(() => {
      const base = dir.replace(/\/$/, "");
      const seen = new Map<string, boolean>();
      for (const k of under(dir)) { const rest = k.slice(base.length + 1); const head = rest.split("/")[0]; seen.set(head, rest.includes("/")); }
      return [...seen].map(([name, isDirectory]) => ({ name, isDirectory })).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    }),
    listTree: (dir) => Effect.sync(() => {
      const base = dir.replace(/\/$/, "");
      const out = new Set<string>();
      for (const k of under(dir)) {
        const rest = k.slice(base.length + 1);
        const parts = rest.split("/");
        for (let i = 1; i < parts.length; i++) out.add(parts.slice(0, i).join("/"));
        out.add(rest);
      }
      return [...out].sort();
    }),
    // Folders are implied by the files under them, so making one writes nothing.
    makeDirectory: () => Effect.void,
    makeTempDirectory: (prefix) => Effect.sync(() => `/tmp/${prefix}${++inode}`),
    isDirectory: (path) => Effect.sync(() => under(path).length > 0),
    rename: (from, to) => Effect.sync(() => { const t = map.get(from); if (t !== undefined) { map.delete(from); map.set(to, t); } }),
    remove: (path) => Effect.sync(() => { map.delete(path); mtimes.delete(path); inodes.delete(path); for (const k of under(path)) map.delete(k); }),
    // Folders are implied by the files under them, so an empty folder is already gone.
    removeEmptyDir: (path) => Effect.sync(() => !map.has(path) && under(path).length === 0),
    link: (from, to) => Effect.suspend(() => {
      const t = map.get(from);
      if (t === undefined || map.has(to)) return Effect.fail(new IoError({ path: from, op: "link", cause: t === undefined ? "missing" : "exists" }));
      map.set(to, t); inodes.set(to, inodes.get(from) ?? ++inode); mtimes.set(to, mtimes.get(from) ?? Date.now());
      return Effect.void;
    }),
  };
};

export const MemoryFs = (files: Record<string, string> = {}) => Layer.succeed(VentureFs, memoryFs(files));

/** Read and parse a JSON file through VentureFs. */
export const readJson = Effect.fnUntraced(function* (path: string): Effect.fn.Return<unknown, IoError | NotFound | ParseError, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const text = yield* fs.readText(path);
  return yield* Effect.try({ try: (): unknown => JSON.parse(text), catch: (cause) => new ParseError({ path, cause }) });
});

/** Write a value as JSON with a trailing newline, the way every Naive record is written. */
export const writeJson = Effect.fnUntraced(function* (path: string, value: unknown): Effect.fn.Return<void, IoError, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  yield* fs.writeText(path, `${JSON.stringify(value, null, 2)}\n`);
});
