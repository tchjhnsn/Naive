# scripts/ship

Measures how fast this repository ships, straight from GitHub, for the ship loop (`.claude/skills/ship-loop/SKILL.md`) and the ship steward (`.github/workflows/ship-steward.yml`).

`bash scripts/ship/cycle-times.sh <owner/repo> [since YYYY-MM-DD]` prints three things: the median, p90 and max hours from opened to merged for PRs merged since the date; the open PRs, oldest first, where anything over 24 hours is backlog; and each CI workflow's run count, median and max minutes, failures and cancellations. It needs `gh`, signed in, and `jq` through `gh --jq`. The default `since` is seven days ago.
