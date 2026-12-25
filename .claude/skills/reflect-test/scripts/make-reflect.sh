#!/usr/bin/env bash
# make-reflect.sh <PR번호> <backend|frontend>
# PR이 바꾼 부분만 test-<side> 위에 얹은 브랜치를 따로 된 폴더에 만든다. 커밋·push는 하지 않는다.
# 폴더 자리는 REFLECT_DIR로 바꿀 수 있다(기본: 임시 폴더의 altsis-reflect).
set -euo pipefail

pr="${1:-}"; side="${2:-}"
if [[ ! "$pr" =~ ^[0-9]+$ || ! "$side" =~ ^(backend|frontend)$ ]]; then
  echo "쓰는 법: make-reflect.sh <PR번호> <backend|frontend>" >&2; exit 2
fi

repo="repos/bmrdevteam/altsis"
root="$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
dir="${REFLECT_DIR:-${TMPDIR:-/tmp}/altsis-reflect}"
tree="$dir/$side"; branch="claude/reflect-$pr-$side"; patch="$dir/$pr-$side.patch"
mkdir -p "$dir"; cd "$root"

head="$(gh api "$repo/pulls/$pr" --jq .head.sha)"
base="$(gh api "$repo/pulls/$pr" --jq .base.sha)"
git fetch -q origin "test-$side" "pull/$pr/head" "$base"
fork="$(git merge-base "$base" "$head")"

# 앞서 만든 폴더를 치운다. 커밋하지 않은 변경이 있으면 git이 거절하고 여기서 멈춘다.
if [[ -d "$tree" ]]; then git worktree remove "$tree"; fi
git worktree prune

paths=("$side")
if [[ "$side" == backend ]]; then paths+=(.github documentation CLAUDE.md); fi
git diff --binary "$fork" "$head" -- "${paths[@]}" > "$patch"
if [[ ! -s "$patch" ]]; then echo "PR #$pr은 $side 쪽을 바꾸지 않았습니다. 건너뜁니다."; exit 0; fi

git worktree add -q -B "$branch" "$tree" "origin/test-$side"
cd "$tree"
applied=yes; git apply -3 --index "$patch" || applied=no

echo "폴더: $tree"
echo "브랜치: $branch"
conflicts="$(git diff --name-only --diff-filter=U)"
if [[ -n "$conflicts" ]]; then
  echo "CONFLICT: 양쪽을 살려 풀고 git add 하세요."; echo "$conflicts"; exit 3
fi
if [[ "$applied" == no ]]; then
  echo "FAILED: 패치가 하나도 얹히지 않았습니다. 시험 브랜치에 없는 파일을 고친 PR일 수 있으니, 그 파일을 만든 PR을 먼저 옮기세요(위 error 줄)."; exit 4
fi
if git diff --cached --quiet; then echo "이미 시험 브랜치에 들어 있습니다. 옮길 것이 없습니다."; exit 0; fi
git diff --cached --stat
