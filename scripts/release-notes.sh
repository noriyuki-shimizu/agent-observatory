#!/usr/bin/env bash
# 前のタグから指定のタグまでのコミットを、GitHub Releases に載せる本文にして出力する。使い方: scripts/release-notes.sh v0.2.0
set -euo pipefail

tag="$1"
previous="$(git describe --tags --abbrev=0 --match 'v*' "${tag}^" 2>/dev/null || true)"

echo '## 変更内容'
echo
git log --no-merges --reverse --format='### %s%n%n%b' ${previous:+"${previous}.."}"${tag}" | sed '/^Co-Authored-By:/d' | cat -s

if [ -n "$previous" ]; then
  echo "**差分**: https://github.com/${GITHUB_REPOSITORY:-noriyuki-shimizu/agent-observatory}/compare/${previous}...${tag}"
fi
