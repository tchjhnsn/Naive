# standards

Up: [terms](../README.md)

## What this is

The outside standards those definitions rest on.

The catalog of outside standards the Everything Ecosystem uses, maps to, has considered or has rejected: one record per standard, each saying what we take from it, which of our nouns and record types use it, and the gaps we found in it (EE-150). A citation of one source, such as a book or a page, stays a reference record; a standard is what many references and nouns rest on. Each record follows [`standard.schema.json`](../../records/standard.schema.json).

## Where things are

| Path | Holds |
|---|---|
| [`bfo.json`](./bfo.json) | Basic Formal Ontology, adopted: the top categories and the meaning of role. |
| [`prov-o.json`](./prov-o.json) | W3C PROV-O, mapped: provenance and the provenance log. |
| [`schema-org.json`](./schema-org.json) | Schema.org, mapped: Customer, and Role as the shape for role records. |
| [`ddd.json`](./ddd.json) | Domain-Driven Design, considered: the Shared Kernel pattern, which names the Everything Ecosystem's shared layer. |
| [`iso-iec-21838-1.json`](./iso-iec-21838-1.json) | ISO/IEC 21838-1, considered: what a top-level ontology is. Not yet confirmed at its url. |
| [`gufo.json`](./gufo.json) | gUFO, considered: relators for supply and resale relationships. |
| [`iof.json`](./iof.json) | Industrial Ontologies Foundry Core and supply chain ontology, considered: supply chain roles. |
| [`sysml-v2.json`](./sysml-v2.json) | SysML v2 and its API, considered: the backbone of the physical systems framework. |
| [`ifc.json`](./ifc.json) | Industry Foundation Classes, considered: building geometry. Not yet confirmed at its url. |
| [`gs1.json`](./gs1.json) | GS1, considered: maker, brand owner and reseller roles for retail. Written from memory, not yet confirmed. |
| [`apqc-pcf.json`](./apqc-pcf.json) | APQC Process Classification Framework, adopted: the 13 functions and the elements nouns cite. |
| [`togaf.json`](./togaf.json) | The TOGAF Standard, adopted: target and baseline architecture, gap, building block, the reference library and capability-based planning. |
| [`iso-iec-ieee-42010.json`](./iso-iec-ieee-42010.json) | ISO/IEC/IEEE 42010, mapped: what an architecture description is. |
| [`iso-iec-ieee-29148.json`](./iso-iec-ieee-29148.json) | ISO/IEC/IEEE 29148, adopted: the concept of operations and the requirements specifications. |
| [`iso-iec-22123-1.json`](./iso-iec-22123-1.json) | ISO/IEC 22123-1, mapped: the tenant, which is the workspace scope level. |
| [`json-schema.json`](./json-schema.json) | JSON Schema, adopted: every record type's schema. |
| [`naics.json`](./naics.json) | NAICS, adopted: a venture's industry. |
| [`dama-dmbok.json`](./dama-dmbok.json) | DAMA-DMBOK, mapped: master data management and the data ownership matrix. |
| [`grade.json`](./grade.json) | GRADE, mapped: certainty of evidence. |
| [`team-topologies.json`](./team-topologies.json) | Team Topologies, adopted: team types and interaction modes. |
| [`st-gallen-business-model-navigator.json`](./st-gallen-business-model-navigator.json) | St. Gallen Business Model Navigator, adopted: the 55 business model patterns. |
| [`semver.json`](./semver.json) | Semantic Versioning, adopted: the version a version scope ships. |
| [`cloudevents.json`](./cloudevents.json) | CloudEvents, mapped: the signal and its type. |
| [`fibo.json`](./fibo.json) | FIBO, mapped: customer in the finance sense. |
| [`nextjs-app-router.json`](./nextjs-app-router.json) | Next.js App Router, mapped: routes, layouts, views, route groups and slots. |
| [`scrum-guide.json`](./scrum-guide.json) | The Scrum Guide, mapped: the definition of done. |
| [`nvca-model-documents.json`](./nvca-model-documents.json) | NVCA model legal documents, mapped: investor rights. |
| [`stage-gate.json`](./stage-gate.json) | Stage-Gate, mapped: exit criteria at a gate. |
| [`whatwg-dom.json`](./whatwg-dom.json) | The DOM Standard, mapped: the event listener. |

The nineteen records after GS1 were added on 2026-12-08 from the citations nouns already carried, each with the url of the reference that cites it where one exists. None is confirmed at its url yet (`checked` is null), and each note says so.

## Run and test

- `node packages/naive/src/terms/standards-test.ts` checks that each id is its file name, that every noun and record type named exists, that an adopted or mapped standard names a user, and that an unconfirmed one says why. `node test.ts` runs it.
- `node packages/naive/src/records/validate.ts` checks each record against its schema.
- `node packages/naive/src/checks/check-nouns.ts` fails on a noun whose `standard` in `ontology.json` is neither an id here nor `ours`, `established` or `none`, on a live noun whose standard does not list it under `used_by.nouns`, on a noun resting on a standard that is only considered or rejected, and on a reference whose `standard` is no id here.
- `node packages/naive/src/terms/catalog-test.ts` fails when a scope of `ontology-catalog.json` does not import exactly the standards its own live nouns rest on, when the catalog's own `imports` are not exactly the standards the shared nouns and the top categories rest on, and on an imported standard that is not adopted or mapped.

## How it connects

- Reads: [`ontology.json`](../ontology.json) for nouns and [`data-model.json`](../../records/data-model.json) for record types.
- Read by: a noun's `standard` in [`ontology.json`](../ontology.json) is an id here, or `ours` (coined), `established` (an established usage no standard here sets, named in the noun's `usage`) or `none`; a noun rests on its own standard and on every standard that lists it under `used_by.nouns`. The scopes of [`ontology-catalog.json`](../ontology-catalog.json) and the catalog itself name the standards they rest on in `imports`. A reference record names the standard it cites in `standard` ([`reference.schema.json`](../../records/reference.schema.json)).
- A status means: adopted, we use its terms as our own; mapped, our terms map onto it under our own names; considered, planned or looked at and nothing uses it yet; rejected, looked at and not used.

## Not built

- Four published standards that nouns' usage names are not in this catalog, because no reference gives their url and the issuer's site refused an automated check: ISO/IEC/IEEE 15288 (seam), ISO/IEC 9075-2 SQL:2011 (as-of view), NATO STANAG 2511 (Admiralty rating) and PMI's Standard for Portfolio Management (lead, portfolio, lead plan). Those nouns say `established` until the records are written: not built.
- A reference that cites a standard this catalog does not hold, such as SPDX, CRediT, ISO/IEC 25010, ITIL 4 or ISO/IEC/IEEE 12207, names none. Adding those standards here is not built.
