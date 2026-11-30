// Where a change sits in Naive's architecture, and how much a reader must care about it.
// Pure: the changelog script, the changelog components and the content check all read these.

// Naive's units in import order, foundation first (the root AGENTS.md): each imports only the
// units before it, so a change low in the stack reaches everything above it.
export const STACK = ["core", "records", "phases", "terms", "store", "platform", "engine", "functions", "checks", "roles", "router", "interfaces"] as const;

// Parts that sit beside the stack rather than in it.
export const BESIDE = ["frameworks", "proofs", "template", "site"] as const;

export type Area = (typeof STACK)[number] | (typeof BESIDE)[number];

export const AREAS: readonly string[] = [...STACK, ...BESIDE];

// The parts of the architecture a set of changed paths touched, in stack order then beside it.
// Docs, decisions, tests at the root and repository scripts name no area.
export function areasOf(paths: readonly string[]): string[] {
  const found = new Set<string>();
  for (const path of paths) {
    if (path.endsWith(".md") || (path.endsWith(".mdx") && !path.startsWith("site/"))) continue;
    const unit = path.match(/^packages\/naive\/src\/([^/]+)\//)?.[1];
    if (unit && (STACK as readonly string[]).includes(unit)) found.add(unit);
    else if (path.startsWith("agents/")) found.add("roles");
    else if (path.startsWith("frameworks/")) found.add("frameworks");
    else if (path.startsWith("packages/naive/lean/")) found.add("proofs");
    else if (path.startsWith("packages/naive/template/")) found.add("template");
    else if (path.startsWith("site/")) found.add("site");
  }
  return AREAS.filter((area) => found.has(area));
}

// The lowest unit of the stack an entry touched, or null when it touched none.
export function lowest(areas: readonly string[]): string | null {
  return STACK.find((unit) => areas.includes(unit)) ?? null;
}

// Rank: how much a reader must care, most first. Internal is hidden unless asked for.
export const RANKS = ["breaking", "feature", "improvement", "fix", "internal"] as const;
export type Rank = (typeof RANKS)[number];

export const RANK_LABEL: Record<Rank, string> = {
  breaking: "Breaking",
  feature: "Feature",
  improvement: "Improvement",
  fix: "Fix",
  internal: "Internal",
};

// The default rank from a pull request title in `type(scope)!: subject` form and the Keep a
// Changelog group the entry sat in. The writer confirms it on the entry.
export function defaultRank(title: string, group: string, breaking: boolean): Rank {
  const type = title.match(/^([a-z]+)(\([^)]*\))?(!)?:/);
  if (breaking || type?.[3]) return "breaking";
  if (group === "Fixed" || type?.[1] === "fix") return "fix";
  if (type && ["refactor", "test", "chore", "ci", "build", "style"].includes(type[1])) return "internal";
  if (type?.[1] === "docs") return group === "Added" ? "feature" : "improvement";
  if (group === "Added") return "feature";
  return "improvement";
}
