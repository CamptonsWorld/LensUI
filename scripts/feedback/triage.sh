#!/usr/bin/env bash
# The only writes Lens's Claude triage can make, on the one issue the workflow named (ISSUE_NUMBER):
#   triage.sh label <label>...   add labels that already exist and that the hub owns
#   triage.sh comment <<'NOTE'   post the one triage note from stdin (once per issue, at most 1,500 characters)
set -euo pipefail
REPO="${GITHUB_REPOSITORY:?}"; N="${ISSUE_NUMBER:?}"
[[ "$N" =~ ^[0-9]+$ ]] || exit 2
case "${1:-}" in
  label)
    shift
    have="$(gh label list --repo "$REPO" --limit 200 --json name --jq '.[].name')"
    for l in "$@"; do
      [[ "$l" =~ ^(area:[a-z-]+|sev:(high|medium|low)|possible-duplicate|needs-info|bug|enhancement|feedback)$ ]] || { echo "label not allowed: $l" >&2; exit 2; }
      grep -qxF "$l" <<<"$have" || { echo "no such label: $l" >&2; exit 2; }
      gh issue edit "$N" --repo "$REPO" --add-label "$l" >/dev/null
    done ;;
  comment)
    f="$(mktemp)"; cat >"$f"
    [[ -s "$f" ]] || { echo "empty note" >&2; exit 2; }
    (( $(wc -c <"$f") <= 1500 )) || { echo "note too long" >&2; exit 2; }
    if gh issue view "$N" --repo "$REPO" --json comments --jq '.comments[].body' | grep -q "lens-triage-note"; then echo "already noted" >&2; exit 0; fi
    { cat "$f"; printf '\n\n<!-- lens-triage-note -->\n'; } | gh issue comment "$N" --repo "$REPO" --body-file - >/dev/null ;;
  *) echo "not allowed: $*" >&2; exit 2 ;;
esac
