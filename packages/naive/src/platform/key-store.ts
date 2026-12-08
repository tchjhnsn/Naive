// The key store: where a holder's private signing keys live on a laptop (docs/design/SIGNED_IDENTITY_2026-12-08.md),
// and the signer that signs an act with one of them. A private key never enters a business folder, git, a provenance
// line or a log: it is one file per key under the config home (NAIVE_CONFIG_HOME, XDG_CONFIG_HOME, else ~/.config,
// each plus naive/keys/), written with mode 0600 in a folder with mode 0700 (VentureFs.writePrivate).
//
//   saveKey({ holder, publicKey, privateKeyPem })   Effect: files the private key under its key id
//   heldKeys()                                      Effect: the key ids this laptop holds
//   signWith(act, keys)                             Effect: the act signed by the first of keys this laptop holds, else null
//   signer(act, keys)                               the signer a call uses: the host's signer hook when one is registered,
//                                                   else this store, and none when hosted with no hook
//
// The store is the laptop default. A host keeps keys its own way and registers the `signer` hook
// (packages/naive/src/core/runtime.ts); with NAIVE_RUNTIME=hosted the store is never read, because a tenant's
// process holds nobody's private key.

import { homedir } from "node:os";
import { join } from "node:path";
import { Effect } from "effect";
import type { IoError } from "../core/effect/errors.ts";
import { VentureFs } from "../core/effect/fs.ts";
import { isHosted, signerHook } from "../core/runtime.ts";
import { keyIdOf, signAct, type Act, type Holder, type SignedAct } from "../core/signing.ts";

/** The folder the keys sit in: the config home plus keys/, outside every business folder. */
export function keysHome(): string {
  const named = process.env.NAIVE_CONFIG_HOME?.trim();
  const home = named || join(process.env.XDG_CONFIG_HOME?.trim() || join(homedir(), ".config"), "naive");
  return join(home, "keys");
}
const fileOf = (keyId: string): string => join(keysHome(), `${keyId}.json`);

type Stored = { id: string; holder: Holder; public_key: string; private_key: string };

/** Files a private key under its key id, and returns the id and where it went. Never the key itself. */
export const saveKey = Effect.fnUntraced(function* (k: { holder: Holder; publicKey: string; privateKeyPem: string }): Effect.fn.Return<{ id: string; where: string }, IoError, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const id = keyIdOf(k.publicKey);
  const body: Stored = { id, holder: k.holder, public_key: k.publicKey, private_key: k.privateKeyPem };
  yield* fs.writePrivate(fileOf(id), `${JSON.stringify(body, null, 2)}\n`);
  return { id, where: fileOf(id) };
});

/** The key ids this laptop holds. */
export const heldKeys = Effect.fnUntraced(function* (): Effect.fn.Return<string[], IoError, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  return (yield* fs.list(keysHome())).filter((n) => /^key-[0-9a-f]{16}\.json$/.test(n)).map((n) => n.slice(0, -".json".length));
});

/** The act signed by the first of `keys` this laptop holds whose holder is the act's, else null. */
export const signWith = Effect.fnUntraced(function* (act: Act, keys: readonly string[]): Effect.fn.Return<SignedAct | null, IoError, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  for (const id of keys) {
    const text = yield* fs.readText(fileOf(id)).pipe(Effect.catchTag("NotFound", () => Effect.succeed(null)));
    if (text === null) continue;
    let k: Stored;
    try { k = JSON.parse(text) as Stored; } catch { continue; }
    if (k.holder?.kind !== act.holder.kind || k.holder.id !== act.holder.id || keyIdOf(k.public_key) !== id) continue;
    return signAct(act, k.private_key, k.public_key);
  }
  return null;
});

/** Signs an act for a call: the host's signer when one is registered, else this laptop's store, and none when hosted. */
export const signer = Effect.fnUntraced(function* (act: Act, keys: readonly string[]): Effect.fn.Return<SignedAct | null, IoError, "naive/VentureFs"> {
  const hook = signerHook();
  if (hook) return yield* Effect.promise(() => Promise.resolve(hook(act, keys)));
  if (isHosted()) return null;
  return yield* signWith(act, keys);
});
