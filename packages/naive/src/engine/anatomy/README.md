# anatomy

Up: [engine](../README.md)

## What this is

The overlap rule for element anatomy (EE-302, [the design](../../../../../docs/design/ELEMENT_ANATOMY_2026-12-04.md)). One accountable element and one writer per record type. Other elements are consulted or informed.

[`overlap.ts`](./overlap.ts) reads the element graph. A record type is an overlap when steps attached to more than one element write it. Attachment is the graph's own: the step's activity, its ancestors, and the function's category. The graph stays the only reader of workflows, roles and record types.

The data model settles an overlap when `function` names one of the functions whose steps write the record type, and that function's category is one of the attached elements. That category is the accountable element. A null `function` settles nothing. The `writer` field says who may perform the write. It does not name the element.

The source map settles a record type the data model does not. Resolution is the source-of-truth rule (EE-042). One matching rule wins, a tie settles nothing, and the owner must be one of the writing functions. An owner is a function id, a `<function>-agent` role, or a role whose accountable elements are that one function.

Anything neither settles is one open decision, `overlap-<record type>`, in `decisions/` at the venture root. The decision door files it, which is the door the router uses to propose a decision. The boundary is fail-open, so the question does not hold the rest of the venture. A decision already filed is left as it is, decided or still open.

```
node packages/naive/src/engine/anatomy/overlap.ts <venture dir> [--propose] [--json]
```

`--propose` files. Without it the command only reports. `--json` prints the kept elements, the open record types and the decisions this run filed.

Cells, grades, counts and the business layer are not built.

```mermaid
flowchart TD
  g["element graph: attached steps and the record types they write"] --> c["classify"]
  m["data model function"] --> c
  s["source map, one rule and no tie"] --> c
  c --> k["kept: one category element"]
  c --> o["open: overlap-record-type"]
  o --> d["decisions/overlap-record-type.decision.json"]
```
