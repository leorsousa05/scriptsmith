#!/usr/bin/env bash
# ---
# name: ci-wait
# description: Wait for the GitHub Actions run of a commit and print the result of each job
# usage: ci-wait.sh [commit]
# ---
set -euo pipefail

# step[input]: Read the commit | HEAD by default
if [[ "${1:-}" == "--help" ]]; then
  echo "usage: ci-wait.sh [commit]"
  exit 0
fi
sha=$(git rev-parse "${1:-HEAD}")

# step[read]: Find the run | it can take a while to appear after a push
id=""
for _ in $(seq 20); do
  id=$(gh run list --commit "$sha" --limit 1 --json databaseId -q '.[0].databaseId // empty')
  [[ -n "$id" ]] && break
  sleep 5
done
# stop: no run for this commit
[[ -n "$id" ]] || { echo "no CI run for $sha" >&2; exit 1; }

# step[process]: Wait for it to finish
status=0
gh run watch "$id" --exit-status >/dev/null || status=$?

# step[output]: Print results | one line per job
gh run view "$id" --json headSha,conclusion,jobs -q '.headSha, .conclusion, (.jobs[] | .name + " " + .conclusion)'
exit "$status"
