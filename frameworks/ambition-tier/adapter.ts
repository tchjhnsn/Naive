// The ambition-tier framework's adapter: an unmigrated venture keeps its tier in venture.json (ambition);
// a migrated one keeps it as a canonical goal of kind scale (foundation/goals/scale.json).
//
// Pure, both ways. The adapter reads no file: the caller hands it the venture record it already holds
// (packages/naive/src/engine/canonical.ts), which reads it through ventureFile, so the hidden layout's
// .naive/business.json is found. Before that, this module read join(dir, "venture.json") and missed it.

import type { Venture } from "../../packages/naive/src/records/types/records.d.ts";

export const TIERS = ["hobby", "survival", "lifestyle", "managed-growth", "aggressive-growth"];
/** The tier written in venture.json, before migration. Pure. */
export const ambitionOf = (v: Venture | null | undefined): NonNullable<Venture["ambition"]> | null => v?.ambition ?? null;
/** venture.json's ambition as a canonical goal of kind scale. Pure. */
export const toScaleGoal = (tier: string, { venture }: { venture?: string } = {}) => ({ id: "scale", ...(venture ? { venture } : {}), statement: `The venture means to grow as a ${tier} venture`, kind: "scale", value: tier, framework: "ambition-tier" });
