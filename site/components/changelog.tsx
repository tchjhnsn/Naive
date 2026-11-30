// The changelog's entries: each carries a rank (how much the reader must care) and the parts of
// Naive's architecture it touched, read from content/changelog-areas.json, which
// scripts/changelog-areas.mjs fills from the files each pull request changed.

import { Children, isValidElement, type ReactNode } from "react";
import areasFile from "../content/changelog-areas.json" with { type: "json" };
import { BESIDE, RANK_LABEL, RANKS, STACK, lowest, type Rank } from "@/lib/areas";
import { ChangelogFilter } from "./changelog-filter";

const known = areasFile as Record<string, { title: string; areas: string[] }>;

export function prsOf(pr: number | string): number[] {
  return String(pr).split(/[\s,]+/).filter(Boolean).map(Number);
}

export function areasFor(pr: number | string): string[] {
  const found = new Set(prsOf(pr).flatMap((n) => known[n]?.areas ?? []));
  return [...STACK, ...BESIDE].filter((area) => found.has(area));
}

function StackStrip({ areas }: { areas: string[] }) {
  const beside = BESIDE.filter((part) => areas.includes(part));
  const touched = STACK.filter((unit) => areas.includes(unit));
  const low = lowest(areas);
  if (!touched.length && !beside.length) return <span className="cl-area cl-area-none">No area</span>;
  return (
    <span className="cl-area" aria-label={`Area: ${[...touched, ...beside].join(", ")}`}>
      <span className="cl-strip" aria-hidden="true">
        {STACK.map((unit) => (
          <span key={unit} className={areas.includes(unit) ? "cl-cell cl-on" : "cl-cell"} title={unit} />
        ))}
      </span>
      <span className="cl-units">
        {touched.join(" · ")}
        {beside.length ? `${touched.length ? " + " : ""}${beside.join(" · ")}` : ""}
      </span>
      {low ? <span className="cl-lowest">from {low}</span> : null}
    </span>
  );
}

export function Entry({ rank, pr, children }: { rank: Rank; pr: number | string; children?: ReactNode }) {
  return (
    <div className="cl-entry" data-rank={rank}>
      <div className="cl-meta">
        <span className={`cl-rank cl-rank-${rank}`}>{RANK_LABEL[rank] ?? rank}</span>
        <StackStrip areas={areasFor(pr)} />
      </div>
      <div className="cl-body">{children}</div>
    </div>
  );
}

// One day of entries. It lists the ranks it holds so the filter can hide a day with none shown.
export function Day({ children }: { date?: string; children?: ReactNode }) {
  const ranks = new Set<string>();
  Children.forEach(children, (child) => {
    if (isValidElement<{ rank?: string }>(child) && typeof child.props.rank === "string") ranks.add(child.props.rank);
  });
  return (
    <section className="cl-day" data-ranks={RANKS.filter((r) => ranks.has(r)).join(" ")}>
      {children}
    </section>
  );
}

export function Changelog({ children }: { children?: ReactNode }) {
  return <ChangelogFilter>{children}</ChangelogFilter>;
}
