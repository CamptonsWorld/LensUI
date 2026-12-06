#!/usr/bin/env bash
# Read-only GitHub access for Lens's Claude triage (.github/workflows/feedback-claude.yml).
# Allows only: issue view <n>, issue list, search issues <words>, label list. Always this repo.
set -euo pipefail
REPO="${GITHUB_REPOSITORY:?}"
case "${1:-} ${2:-}" in
  "issue view")
    [[ "${3:-}" =~ ^[0-9]+$ ]] || { echo "issue number required" >&2; exit 2; }
    exec gh issue view "$3" --repo "$REPO" --json number,title,body,labels,state,author,comments,createdAt ;;
  "issue list")
    exec gh issue list --repo "$REPO" --state all --limit 50 --json number,title,labels,state ;;
  "search issues")
    shift 2
    q="$*"
    if [[ "$q" =~ (repo:|org:|user:) ]]; then echo "search is limited to this repository" >&2; exit 2; fi
    exec gh search issues "$q" --repo "$REPO" --limit 10 --json number,title,state,url ;;
  "label list")
    exec gh label list --repo "$REPO" --limit 200 --json name,description ;;
  *) echo "not allowed: $*" >&2; exit 2 ;;
esac
