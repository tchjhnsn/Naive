// Stage badges: New, Preview, Deprecated and Not built, read from content/stages.json.
// Stable shows no badge, so a badge stands out. New is computed at build time from the since date.

import { BADGE_LABEL, badgesFor, stages, type Badge, type StageEntry } from "@/lib/stages";

export function StageBadge({ badge }: { badge: Badge }) {
  return <span className={`stage-badge stage-${badge}`}>{BADGE_LABEL[badge]}</span>;
}

export function StageBadges({ entry }: { entry: StageEntry | undefined }) {
  const badges = badgesFor(entry, new Date());
  if (!badges.length) return null;
  return (
    <span className="stage-badges">
      {badges.map((badge) => <StageBadge key={badge} badge={badge} />)}
    </span>
  );
}

// <Stage id="naive target" /> in a page: the command's badges, beside where it is named.
export function Stage({ id }: { id: string }) {
  return <StageBadges entry={stages.commands[id]} />;
}

// <Stages /> in a page: every command with its stage and the date it shipped, newest first.
export function Stages() {
  const rows = Object.entries(stages.commands).sort(([a, x], [b, y]) => (y.since ?? "").localeCompare(x.since ?? "") || a.localeCompare(b));
  return (
    <table className="stage-table">
      <thead>
        <tr><th>Command</th><th>Stage</th><th>Since</th></tr>
      </thead>
      <tbody>
        {rows.map(([id, entry]) => (
          <tr key={id}>
            <td><code>{id}</code></td>
            <td>{badgesFor(entry, new Date()).length ? <StageBadges entry={entry} /> : <span className="stage-stable">Stable</span>}</td>
            <td>{entry.since ?? ""}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
