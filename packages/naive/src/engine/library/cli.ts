#!/usr/bin/env node
// naive library: the reference library from the terminal (EE-285).
//
//   naive library import <business dir>... --to <library dir> [--texts]   import observed businesses and index them
//   naive library index --to <library dir>                                rebuild the index from where each company came from
//   naive library companies [--to <dir>] [--json]                         every company in the index
//   naive library search "<words>" [--kind company|person|fact|measure|document] [--company <id>] [--json]
//   naive library room <company> [--json]                                 a company's data room: overview, functions, gaps
//   naive library doc <company> <document> [--json]                       one document of the data room
//   naive library people [<person>] [--json]                              people in public roles, across companies
//
// The library folder is `--to`, else NAIVE_LIBRARY_DIR. It is never inside the repository.

import { join, resolve } from "node:path";
import { Effect } from "effect";
import { CannotRun, NotFound } from "../../core/effect/errors.ts";
import { VentureFs } from "../../core/effect/fs.ts";
import { runMain } from "../../core/effect/run.ts";
import { importBusiness } from "./import.ts";
import { INDEX_FILE, SqliteLibrary } from "./index-db.ts";
import { LibraryStore } from "./store.ts";
import { dataRoom, renderDocument } from "./data-room.ts";

if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2);
  const flag = (name: string) => argv.includes(`--${name}`);
  const opt = (name: string) => { const i = argv.indexOf(`--${name}`); return i >= 0 ? argv[i + 1] : undefined; };
  const VALUED = new Set(["--to", "--kind", "--company", "--limit"]);
  const positional = argv.filter((a, i) => !a.startsWith("--") && !VALUED.has(argv[i - 1] ?? ""));
  const [sub, ...args] = positional;
  const json = flag("json");
  const dirArg = opt("to") ?? process.env.NAIVE_LIBRARY_DIR;
  const usage = (message: string) => new CannotRun({ message });
  const out = (value: unknown, text: () => string) => Effect.sync(() => console.log(json ? JSON.stringify(value, null, 2) : text()));

  const program = Effect.gen(function* () {
    if (!sub) return yield* out(null, () => "naive library import | index | companies | search | room | doc | people (see the header of engine/library/cli.ts)");
    if (!dirArg) return yield* usage("naive library: name the library folder with --to <dir> or NAIVE_LIBRARY_DIR");
    const dir = resolve(dirArg);
    // Every query reads the index the import wrote; a folder with none fails NotFound before anything runs.
    const reading = <A, E>(effect: Effect.Effect<A, E, "naive/LibraryStore" | "naive/VentureFs">) => effect.pipe(Effect.provide(SqliteLibrary(dir, { readOnly: true })));
    const writing = <A, E>(effect: Effect.Effect<A, E, "naive/LibraryStore" | "naive/VentureFs">) => effect.pipe(Effect.provide(SqliteLibrary(dir)));
    if (sub === "import") {
      if (!args.length) return yield* usage("naive library import: name at least one business folder");
      const results = yield* writing(Effect.forEach(args, (b) => importBusiness(dir, resolve(b), { texts: flag("texts") })));
      return yield* out(results, () => results.map((r) => `${r.id}  ${r.name}  ${Object.entries(r.counts).map(([k, v]) => `${v} ${k}`).join(", ")}, ${r.parties} parties`).join("\n"));
    }
    if (sub === "index") {
      const list = yield* reading(Effect.gen(function* () { return yield* (yield* LibraryStore).sources(); }));
      const fs = yield* VentureFs;
      const missing: string[] = [];
      for (const s of list) if (!s.source || !(yield* fs.exists(s.source))) missing.push(s.id);
      if (missing.length) return yield* new NotFound({ what: `source folder for ${missing.join(", ")}` });
      yield* fs.remove(join(dir, INDEX_FILE));
      const results = yield* writing(Effect.forEach(list, (s) => importBusiness(dir, s.source, { texts: s.texts })));
      return yield* out(results, () => `rebuilt ${INDEX_FILE}: ${results.map((r) => r.id).join(", ")}`);
    }
    return yield* reading(Effect.gen(function* () {
      const store = yield* LibraryStore;
      if (sub === "companies") {
        const rows = yield* store.companies();
        return yield* out(rows, () => rows.map((c) => `${c.id.padEnd(12)} ${c.name.padEnd(28)} ${c.tickers.padEnd(6)} ${c.naics} ${c.naicsTitle}  ${c.filings} filings, ${c.measures} measures, ${c.people} people`).join("\n"));
      }
      if (sub === "search") {
        const q = args.join(" ");
        const hits = yield* store.search(q, { kind: opt("kind"), company: opt("company"), limit: Number(opt("limit") ?? 20) });
        return yield* out(hits, () => hits.length ? hits.map((h) => `${h.kind.padEnd(9)} ${h.companyName.padEnd(24)} ${h.title}\n          ${h.snippet.replace(/\s+/g, " ")}`).join("\n") : `no match for "${q}"`);
      }
      if (sub === "room") {
        const src = yield* store.loadCompany(args[0] ?? "");
        if (!src) return yield* new NotFound({ what: "company", path: args[0] ?? "" });
        const room = dataRoom(src);
        return yield* out(room, () => [
          `${room.business.name}`,
          ...room.overview.card.map((c) => `  ${c.label}: ${c.value}`),
          ...room.functions.filter((f) => f.documents.length).map((f) => `\n${f.label}\n${f.documents.map((d) => `  [${d.kind}] ${d.title}${d.gap ? "  (gap)" : `  ${d.count}`}`).join("\n")}`),
          `\nGaps: ${room.gaps.length}`,
        ].join("\n"));
      }
      if (sub === "doc") {
        const src = yield* store.loadCompany(args[0] ?? "");
        const doc = src ? renderDocument(src, args[1] ?? "") : null;
        if (!doc) return yield* new NotFound({ what: "data room document", path: `${args[0] ?? ""}/${args[1] ?? ""}` });
        return yield* out(doc, () => `${doc.title} [${doc.kind}]\n${doc.lede}\n\n${JSON.stringify(doc.blocks, null, 1).slice(0, 4000)}`);
      }
      if (sub === "people") {
        const rows = yield* store.people(args[0]);
        return yield* out(rows, () => rows.length ? rows.map((p) => `${p.name}: ${p.roles.map((r) => `${r.role}, ${r.companyName}`).join("; ")}`).join("\n") : "no people indexed yet");
      }
      return yield* usage("naive library import | index | companies | search | room | doc | people (see the header of engine/library/cli.ts)");
    }));
  });
  void runMain(program);
}
