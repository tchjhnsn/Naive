#!/usr/bin/env bash
# Measure how fast PRs ship in a repo, straight from GitHub. No manual logging.
# Usage: cycle-times.sh <owner/repo> [since YYYY-MM-DD, default 7 days ago]
# The runs are read one UTC day at a time, because the runs API returns at most 1000 results for
# any `created` filter. CI_RUN_CHUNK lowers that per-day cap (default 1000), for testing.
set -euo pipefail
REPO=${1:?owner/repo}
SINCE=${2:-$(date -u -v-7d +%Y-%m-%d 2>/dev/null || date -u -d '7 days ago' +%Y-%m-%d)}

echo "== Merged PRs since $SINCE: hours from opened to merged"
gh pr list --repo "$REPO" --state merged --search "merged:>=$SINCE" --limit 200 \
  --json number,createdAt,mergedAt --jq '
  map(((.mergedAt|fromdate)-(.createdAt|fromdate))/3600) | sort as $h
  | if ($h|length)==0 then "none" else
    "count \($h|length)  median \($h[(($h|length)/2|floor)]*10|round/10)h  p90 \($h[(($h|length)*0.9|floor)]*10|round/10)h  max \($h[-1]*10|round/10)h" end'

echo "== Open PRs, oldest first (anything over 24h is backlog)"
gh pr list --repo "$REPO" --state open --limit 200 --json number,createdAt,isDraft,title --jq '
  sort_by(.createdAt)[] | "\(((now-(.createdAt|fromdate))/3600)|floor)h\t#\(.number)\t\(if .isDraft then "draft" else "ready" end)\t\(.title[0:60])"'

# The runs API returns at most 1000 results for any query with a `created` filter, whatever
# --limit says, so one query over a week silently drops everything past the first 1000 and no
# --limit can reach the rest. Read the window one UTC day at a time and add the days up: each
# query stays under the cap, and a day that reaches it names itself. (The API's own total_count
# saturates at 2500 on this endpoint, so the per-day counts are the only exact measure.)
CHUNK_CAP=${CI_RUN_CHUNK:-1000}
TODAY=$(date -u +%Y-%m-%d)
next_day() {
  date -u -j -v+1d -f %Y-%m-%d "$1" +%Y-%m-%d 2>/dev/null || date -u -d "$1 + 1 day" +%Y-%m-%d
}

RUNS="[]"
RUN_COUNT=0
CAPPED_DAYS=""
DAY=$SINCE
while [[ ! "$DAY" > "$TODAY" ]]; do
  DAY_RUNS=$(gh run list --repo "$REPO" --created "$DAY" --limit "$CHUNK_CAP" \
    --json workflowName,conclusion,status,createdAt,updatedAt)
  DAY_COUNT=$(jq 'length' <<<"$DAY_RUNS")
  RUN_COUNT=$((RUN_COUNT + DAY_COUNT))
  if [ "$DAY_COUNT" -ge "$CHUNK_CAP" ]; then CAPPED_DAYS="$CAPPED_DAYS $DAY"; fi
  RUNS=$(jq -s 'add' <<<"$RUNS
$DAY_RUNS")
  DAY=$(next_day "$DAY")
done

echo "== CI workflow runs since $SINCE: wall-clock minutes from a run's creation to its last update"
echo "   ($RUN_COUNT runs read, one day at a time through $TODAY; wall clock includes queue time, so it is not billed Actions minutes)"
if [ -n "$CAPPED_DAYS" ]; then
  echo "   WARNING: these days reached the $CHUNK_CAP-run cap, so they undercount:$CAPPED_DAYS"
  echo "   The numbers below undercount. Read those days in hour slices (gh run list --created '<day>T00:00:00..<day>T11:59:59')."
fi
jq -r '
  map(select(.status=="completed" and .conclusion!="skipped"))
  | group_by(.workflowName)[]
  | (map(((.updatedAt|fromdate)-(.createdAt|fromdate))/60) | sort) as $m
  | "\(.[0].workflowName)\truns \(length)\tmedian \($m[(($m|length)/2|floor)]|floor)m wall\tmax \($m[-1]|floor)m wall\tfail \(map(select(.conclusion=="failure"))|length)\tcancelled \(map(select(.conclusion=="cancelled"))|length)"' <<<"$RUNS"
