#!/usr/bin/env bash
# Puts the finished game on the branch that GitHub Pages serves. Only what changed is added; nothing is ever forced.
#   tools/pages.sh          build and commit, on this computer only
#   tools/pages.sh --push   and send it: from then on it is public
set -euo pipefail
cd "$(dirname "$0")/.."
branch=gh-pages from=$(git rev-parse --short HEAD) tree=$(mktemp -d)
[ -z "$(git status --porcelain)" ] || { echo "Commit first, so that the site can say what it was made from."; exit 1; }
trap 'git worktree remove --force "$tree" 2>/dev/null || true; rm -rf "$tree"' EXIT
npx tsc --noEmit
npx vite build --mode pages
if git fetch -q origin "$branch" 2>/dev/null; then git worktree add -q -B "$branch" "$tree" FETCH_HEAD
elif git show-ref -q --verify "refs/heads/$branch"; then git worktree add -q "$tree" "$branch"
else git worktree add -q --orphan -b "$branch" "$tree"; fi
find "$tree" -mindepth 1 -maxdepth 1 ! -name .git -exec rm -rf {} +
cp -a dist/. "$tree/"
git -C "$tree" add -A
if git -C "$tree" diff --cached --quiet; then echo "Nothing new since the last time."; else git -C "$tree" commit -qm "Site: built from $from${NOTE:+

$NOTE}"; fi
git -C "$tree" show --stat --format='%h %s' | tail -1
if [ "${1:-}" = --push ]; then git -C "$tree" push -u origin "$branch"; else echo "Not sent. tools/pages.sh --push sends it."; fi
