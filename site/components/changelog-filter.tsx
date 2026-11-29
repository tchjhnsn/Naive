"use client";

// The changelog's rank filter and the Show internal switch. Filtering is CSS over data attributes,
// so every entry stays in the page and in its Markdown copy.

import { useState, type ReactNode } from "react";

const CHOICES = [
  ["all", "All"],
  ["breaking", "Breaking"],
  ["feature", "Feature"],
  ["improvement", "Improvement"],
  ["fix", "Fix"],
] as const;

export function ChangelogFilter({ children }: { children?: ReactNode }) {
  const [rank, setRank] = useState<string>("all");
  const [internal, setInternal] = useState(false);
  return (
    <div className="cl" data-filter={rank} data-internal={internal ? "shown" : "hidden"}>
      <div className="cl-controls" role="group" aria-label="Filter changes by rank">
        {CHOICES.map(([value, label]) => (
          <button key={value} type="button" className="cl-choice" aria-pressed={rank === value} onClick={() => setRank(value)}>
            {label}
          </button>
        ))}
        <label className="cl-toggle">
          <input type="checkbox" checked={internal} onChange={(e) => setInternal(e.target.checked)} />
          Show internal
        </label>
      </div>
      {children}
    </div>
  );
}
