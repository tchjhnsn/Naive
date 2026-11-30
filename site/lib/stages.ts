// The stage of a docs page or a naive command, read from content/stages.json, and the badge it
// shows. Stable shows none. New is computed from the since date, so it drops off by itself.

import stagesFile from "../content/stages.json" with { type: "json" };

export const STAGES = ["preview", "stable", "deprecated", "not-built"] as const;
export type Stage = (typeof STAGES)[number];

export type StageEntry = { maturity: Stage; since?: string; replaced_by?: string; removal?: string };

type StagesFile = {
  new_days: number;
  preview_warn_days: number;
  pages: Record<string, StageEntry>;
  commands: Record<string, StageEntry>;
};

export const stages = stagesFile as unknown as StagesFile;

export type Badge = "new" | "preview" | "deprecated" | "not-built";

export const BADGE_LABEL: Record<Badge, string> = {
  new: "New",
  preview: "Preview",
  deprecated: "Deprecated",
  "not-built": "Not built",
};

const DAY = 86_400_000;

// Whole days from an ISO date to a moment, counted in UTC.
export function daysSince(since: string, now: Date): number {
  return Math.floor((now.getTime() - Date.parse(`${since}T00:00:00Z`)) / DAY);
}

// The badges an entry shows, most important first: its stage when it is not stable, and New when
// it shipped within newDays. A deprecated or unbuilt entry is never New.
export function badgesFor(entry: StageEntry | undefined, now: Date, newDays = stages.new_days): Badge[] {
  if (!entry) return [];
  const badges: Badge[] = [];
  if (entry.maturity === "deprecated" || entry.maturity === "not-built") return [entry.maturity];
  if (entry.since && daysSince(entry.since, now) < newDays && daysSince(entry.since, now) >= 0) badges.push("new");
  if (entry.maturity === "preview") badges.push("preview");
  return badges;
}

// The stage entry for a docs page from its URL slug: /docs is index, a folder is its index page.
export function pageEntry(slug: readonly string[] | undefined): StageEntry | undefined {
  const path = (slug ?? []).join("/");
  if (!path) return stages.pages.index;
  return stages.pages[path] ?? stages.pages[`${path}/index`];
}
