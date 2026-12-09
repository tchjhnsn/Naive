// strategy/second-door as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// second-door.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { code, generate, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "second-door",
  function: "strategy",
  title: "Start from what the maker already made: ask what they had in mind, then show the gap",
  goal: "A maker who has already made something has the idea they had in mind written as target parts they accepted themselves, each part read against the baseline from cited evidence of what exists, and every gap the current phase gate reads open as a decision only the maker settles.",
  measures: ["learning"],
  trigger: { kind: "request" },
  reads: ["venture", "foundation/target", "foundation/target/products/[id]", "foundation/target/gap", "product", "markets", "industries", "identity/venture-anatomy", "decisions/*"],
  steps: [
    person("ask-what-you-had-in-mind", { do: "Before reading anything that exists, ask the maker what they had in mind when they set out to make the thing: what it is for, who it is for, what it does for them and how the business around it works. Take the answer in the maker's own words, and do not describe what was made back to them, so the answer is the idea and not the thing.", ask: true }),
    generate("draft-target-parts", { do: "Turn the maker's answer into parts of the target architecture, one per slot the answer speaks to (a sub-matrix of the Venture Anatomy Matrix, a column of the Product Anatomy Matrix, or a linked goal, requirement or bet), each in the maker's words with origin original, and propose each with naive target propose so it lands as a candidate on the target's open decision. Never give a part accepted_by or accepted_at, and leave a slot the answer does not speak to empty.", writes: ["decisions/*"], raises: ["strategy-or-constitution"] }),
    person("maker-accepts", { do: "The maker reads each proposed part and accepts the ones that say what they had in mind with naive target accept <part> --by <person>, or withdraws the rest. Only the maker accepts a part; the agent waits." }),
    code("read-the-baseline", { do: "Read the baseline of each accepted part from what exists with naive target gap --json: a slot's value counts only when its record carries supporting evidence or a person wrote it, so a value with neither is unknown. For each unknown part, name what exists that could show it (a product card, the repository, an interview, a telemetry count) and the record that would hold the evidence." }),
    code("show-the-gap", { do: "Show the maker the gap with naive target gap, part by part as met, open because it differs or open because the baseline is unknown, and file one decision for each gap the current phase gate reads with naive target gap --propose, whose candidates are change the thing and change the target. Only the maker decides each one.", writes: ["decisions/*"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "target-holds", kind: "conformance", check: "node packages/naive/src/checks/check-target.ts \"$NAIVE_VENTURE\"" },
    { id: "the-idea-came-first", kind: "review", check: "Was every proposed part drafted from the maker's answer to what they had in mind rather than from what exists, and was every accepted part accepted by the maker?", reviewer: "strategy-lead" },
  ],
});
