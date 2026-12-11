#!/usr/bin/env bash
# Reports the daily live check through one GitHub issue labelled
# site-health: opened (or commented on) when the check fails, closed when it
# passes again. At most one such issue is open at a time.
#   health-issue.sh fail|ok <run-url>      (needs GH_TOKEN and GH_REPO or a checkout)
# Plan: docs/architecture/ci-health-analytics.md (Task 3.3).
set -euo pipefail

result="${1:?usage: health-issue.sh fail|ok <run-url>}"
run_url="${2:?usage: health-issue.sh fail|ok <run-url>}"

gh label create site-health --color B60205 --description "The daily live site check" --force >/dev/null
open_issue="$(gh issue list --label site-health --state open --json number -q '.[0].number')"

case "$result" in
  fail)
    if [[ -n "$open_issue" ]]; then
      gh issue comment "$open_issue" --body "Still failing: $run_url"
    else
      gh issue create --title "Live site check failing" --label site-health --body "$run_url"
    fi
    ;;
  ok)
    if [[ -n "$open_issue" ]]; then
      gh issue comment "$open_issue" --body "Passing again: $run_url"
      gh issue close "$open_issue"
    fi
    ;;
  *)
    echo "usage: health-issue.sh fail|ok <run-url>" >&2
    exit 2
    ;;
esac
