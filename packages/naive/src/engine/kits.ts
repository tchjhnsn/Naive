// Mentura kits, as the framework sees them (EE-071): data only. A kit lives in the app that installs it,
// at <NAIVE_KITS>/<name>/kit.json, and extends one Naive package or one framework command. The framework
// reads a kit's manifest by path and runs its entry as a separate process, never importing the app's
// code (packages/naive/src/checks/check-boundary.ts), the way a Next.js build loads a deployment adapter it was pointed
// at. Without NAIVE_KITS there are no kits, and nothing here fails because of it.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Effect, Predicate } from "effect";
import { type IoError, ParseError } from "../core/effect/errors.ts";
import { readJson, VentureFs } from "../core/effect/fs.ts";
import type { Kit } from "../records/types/records.d.ts";

/** An installed kit: its kit.json with the folder it sits in and the manifest's path. */
export type InstalledKit = Kit & { dir: string; path: string };

/** Every installed kit: { name, path, dir, ...kit.json }, from the folder NAIVE_KITS names. */
export function kits(root = process.env.NAIVE_KITS): InstalledKit[] {
  if (!root || !existsSync(root)) return [];
  return readdirSync(root, { withFileTypes: true }).filter((e) => e.isDirectory() && existsSync(join(root, e.name, "kit.json")))
    .map((e) => ({ ...JSON.parse(readFileSync(join(root, e.name, "kit.json"), "utf8")), dir: join(root, e.name), path: join(root, e.name, "kit.json") }));
}

/** The kit that extends a framework command (such as "upgrade --agent"), or null. */
export const kitFor = (command: string): InstalledKit | null => kits().find((k) => k.extends?.command === command) ?? null;

/** One kit by name, or null. */
export const kit = (name: string): InstalledKit | null => kits().find((k) => k.name === name) ?? null;

/** The kit in one folder, read through VentureFs, or null when it holds no kit.json. A kit.json that is not a JSON
 *  object fails with ParseError. */
const readKit = Effect.fnUntraced(function* (dir: string): Effect.fn.Return<InstalledKit | null, IoError | ParseError, "naive/VentureFs"> {
  const path = join(dir, "kit.json");
  if (!(yield* (yield* VentureFs).exists(path))) return null;
  const value = yield* readJson(path).pipe(Effect.catchTag("NotFound", () => Effect.succeed(null)));
  if (value === null) return null;
  if (!Predicate.isObject(value)) return yield* new ParseError({ path, cause: "a kit.json is a JSON object" });
  // The parse boundary: kit.schema.json is the kit's contract, and each field is checked where it is read.
  return { ...(value as Kit), dir, path };
});

/** Every installed kit, read through VentureFs from the folder NAIVE_KITS names, by folder name. None without a root. */
export const kitsEffect = Effect.fnUntraced(function* (root: string | undefined = process.env.NAIVE_KITS): Effect.fn.Return<InstalledKit[], IoError | ParseError, "naive/VentureFs"> {
  if (!root) return [];
  const out: InstalledKit[] = [];
  for (const name of yield* (yield* VentureFs).list(root)) {
    const k = yield* readKit(join(root, name));
    if (k) out.push(k);
  }
  return out;
});

/** One installed kit by name, read through VentureFs: <root>/<name>/kit.json when its name is that name, else null. */
export const kitEffect = Effect.fnUntraced(function* (name: string, root: string | undefined = process.env.NAIVE_KITS): Effect.fn.Return<InstalledKit | null, IoError | ParseError, "naive/VentureFs"> {
  if (!root) return null;
  const k = yield* readKit(join(root, name));
  return k && k.name === name ? k : null;
});
