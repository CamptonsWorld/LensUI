#!/usr/bin/env bash
# The only writes Lens's Claude triage can make, on the one issue the workflow named (ISSUE_NUMBER):
#   triage.sh label <label>...   add labels that already exist and that the hub owns
#   triage.sh comment <approved|declined> <reason> <<'NOTE'
#                                post the one triage note from stdin (once per issue, at most 1,500 characters),
#                                add the verdict label, and keep the reason in a hidden line Mission Control reads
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
    v="${2:-}"; reason="${3:-}"
    [[ "$v" == approved || "$v" == declined ]] || { echo "verdict must be approved or declined" >&2; exit 2; }
    reason="$(printf '%s' "$reason" | tr -d '\r\n' | sed 's/--//g; s/[<>]//g' | cut -c1-200)"
    [[ -n "$reason" ]] || { echo "give a reason" >&2; exit 2; }
    f="$(mktemp)"; cat >"$f"
    [[ -s "$f" ]] || { echo "empty note" >&2; exit 2; }
    (( $(wc -c <"$f") <= 1500 )) || { echo "note too long" >&2; exit 2; }
    if gh issue view "$N" --repo "$REPO" --json comments --jq '.comments[].body' | grep -q "lens-triage-note"; then echo "already noted" >&2; exit 0; fi
    { cat "$f"; printf '\n\n<!-- lens-triage-note -->\n<!-- lens-verdict: %s: %s -->\n' "$v" "$reason"; } | gh issue comment "$N" --repo "$REPO" --body-file - >/dev/null
    gh label create "$v" --repo "$REPO" --color "$([[ $v == approved ]] && echo 2da44e || echo 8c959f)" >/dev/null 2>&1 || true
    gh issue edit "$N" --repo "$REPO" --add-label "$v" >/dev/null ;;
  *) echo "not allowed: $*" >&2; exit 2 ;;
esac
