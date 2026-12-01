// Record generator for a function's document elements (EE-283): the essential documents of one function and the
// elements they are made of, each element with exactly one home, a record type and its fields. The registry is
// packages/naive/src/functions/<function>/elements.json in the framework, so the generator drafts a whole registry
// and says the file it belongs in; it is a change to the framework (a pull request), not a venture route.
// packages/naive/src/checks/check-elements.ts holds the result to the data model.
import { cli, drop, questions, schemaOf, validate } from "./generate.ts";
import type { DocumentElements } from "../../records/types/records.d.ts";

export const record = "document-elements";
export const describe = () => ({ record, ask: questions(schemaOf(record)), file: "packages/naive/src/functions/<function>/elements.json" });

export function draft(a: Partial<DocumentElements>) {
  if (!a.function || !a.documents?.length || !a.elements?.length)
    return { ok: false, record, errors: ["a registry needs its function, its documents and the elements they are made of"] };
  const rec = drop({ function: a.function, apqc: a.apqc, spec: a.spec, decided: a.decided, documents: a.documents, elements: a.elements }) as DocumentElements;
  const v = validate(record, rec);
  return { ok: v.ok, record, file: `packages/naive/src/functions/${a.function}/elements.json`, draft: rec, errors: v.errors };
}

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli({ record, describe, draft });
