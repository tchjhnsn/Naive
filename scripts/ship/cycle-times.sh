#!/usr/bin/env bash
# Measure how fast PRs ship in a repo, straight from GitHub. No manual logging.
# Usage: cycle-times.sh <owner/repo> [since YYYY-MM-DD, default 7 days ago]
# CI_RUN_LIMIT caps how many workflow runs are read (default 5000).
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

# gh pages the runs API internally up to --limit, newest first, so a window with more runs than
# the limit silently drops its oldest. Read every run in the window by default, and say so when
# the limit is still reached, because a truncated window undercounts.
RUN_LIMIT=${CI_RUN_LIMIT:-5000}
RUNS=$(gh run list --repo "$REPO" --created ">=$SINCE" --limit "$RUN_LIMIT" \
  --json workflowName,conclusion,status,createdAt,updatedAt)
RUN_COUNT=$(jq 'length' <<<"$RUNS")

echo "== CI workflow runs since $SINCE: wall-clock minutes from a run's creation to its last update"
echo "   ($RUN_COUNT runs read; wall clock includes queue time, so it is not billed Actions minutes)"
if [ "$RUN_COUNT" -ge "$RUN_LIMIT" ]; then
  echo "   WARNING: hit the $RUN_LIMIT-run limit, so only the $RUN_LIMIT newest runs since $SINCE are counted."
  echo "   The numbers below undercount. Rerun with CI_RUN_LIMIT=$((RUN_LIMIT * 2))."
fi
jq -r '
  map(select(.status=="completed" and .conclusion!="skipped"))
  | group_by(.workflowName)[]
  | (map(((.updatedAt|fromdate)-(.createdAt|fromdate))/60) | sort) as $m
  | "\(.[0].workflowName)\truns \(length)\tmedian \($m[(($m|length)/2|floor)]|floor)m wall\tmax \($m[-1]|floor)m wall\tfail \(map(select(.conclusion=="failure"))|length)\tcancelled \(map(select(.conclusion=="cancelled"))|length)"' <<<"$RUNS"
