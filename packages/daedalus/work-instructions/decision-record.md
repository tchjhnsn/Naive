<!-- Copied 2026-12-19 from Torian's account skill "decision-record" so builders outside Claude can read it. The account skill is the source until EE-413 work instructions move here for good. -->


# Decision record

A card answer is not a record. Decisions decay when the answer stays in chat and nothing in the repo fails until it is carried out (everything-ecosystem#141). This skill closes that gap.

## Trigger

- A person picks an option on a decision card.
- A person states a decision in words ("we decided", "yes, do X", "X replaces Y").
- You find code or docs that contradict an in-force decision.

## Steps, same turn as the answer

1. **Write the record** in `docs/decisions/EE-<NNN>.json` (one file per decision) or the entity's ledger (Polity D-NNN). Next free id. Fields: id, date, title, decision, status `in-force`, rationale, `related`, `supersedes`, and `affects`.
2. **Fill `affects`** with everything the decision changes, so a check can test it:
   - `term:<id>` for glossary terms (run the vocabulary pipeline on any new or changed term);
   - `path:<glob>` for folders or files that must exist, move or go away;
   - `record:<type>` or `record:<type>.<field>` for schema changes;
   - `decision:<id>` for decisions it supersedes or depends on.
3. **Supersede.** Set each superseded record's status to `superseded` and list it in `supersedes`. Never delete a record.
4. **Regenerate derived files** (`node schema/record-types.ts`) and run `python3 validate.py` plus the decision tests.
5. **Check conformance.** For each `affects` entry, compare the repo to the decision. Each mismatch is either work in this branch or a problem record (run the problem-loop skill). An in-force decision whose `affects` the repo does not satisfy is an open requirement, not a done decision.
6. **Propagate up.** Find where the affected terms and paths are used (READMEs, docs, the glossary, other decisions) and list what must change.
7. **Report** in one line: the record id, what it supersedes, and what still does not conform.

## Git

Torian controls git. Stage the change on a branch and draft the commit message; commit and push only on an explicit OK that names the action. Agents open draft PRs and never merge.

## Do not

- Do not leave a decision only in chat, a doc or memory.
- Do not mark a decision done because the record exists; done means the conformance check passes.
- Do not reformat whole JSON files when inserting a record; make the minimal text edit.