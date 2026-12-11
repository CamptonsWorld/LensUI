#!/usr/bin/env bash
# Installs the browser test tools CI needs that are not in the lockfile: Playwright (pinned by the
# caller), any extra npm packages, and Chromium with its system libraries.
#
#   bash tools/test/install-test-tools.sh playwright@1.63.0 axe-core@4
#
# Why a script: this step normally takes about 20 s, but on 2026-12-04 it took 12, 12 and 27
# minutes on three runs (a stuck download or package mirror), which pushed the headless job past
# its limit and got it cancelled near the end. Each try now has a time limit, and a try that fails
# or hangs is repeated once. A second failure fails the step, in minutes instead of half an hour.
#
# Env: INSTALL_TRY_SECONDS (default 300), the time limit for one try.
set -u
if [ "$#" -eq 0 ]; then
  echo "usage: install-test-tools.sh <npm package>..." >&2
  exit 2
fi
LIMIT="${INSTALL_TRY_SECONDS:-300}"

try() {
  timeout --kill-after=15 "$LIMIT" npm install --no-save --no-package-lock "$@" || return 1
  timeout --kill-after=15 "$LIMIT" npx playwright install --with-deps chromium || return 1
}

for n in 1 2; do
  start=$(date +%s)
  if try "$@"; then
    echo "Test tools installed in $(( $(date +%s) - start )) s (try $n)."
    exit 0
  fi
  took=$(( $(date +%s) - start ))
  if [ "$n" -eq 1 ]; then
    echo "::warning::Installing the test tools failed or hung after ${took} s. Trying once more."
    sleep 10
  fi
done
echo "::error::Installing the test tools failed twice (last try ${took} s, limit ${LIMIT} s each)."
exit 1
