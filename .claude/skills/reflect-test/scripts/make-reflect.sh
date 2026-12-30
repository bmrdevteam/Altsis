#!/usr/bin/env bash
# make-reflect.sh <PR번호 | 앞커밋..뒤커밋> <backend|frontend>
# PR(또는 v20의 두 커밋 사이)이 바꾼 부분만 test-<side> 위에 얹은 브랜치를 따로 된 폴더에 만든다. 커밋·push는 하지 않는다.
# 폴더 자리는 REFLECT_DIR로 바꿀 수 있다(기본: 임시 폴더의 altsis-reflect).
set -euo pipefail

what="${1:-}"; side="${2:-}"
if [[ ! "$what" =~ ^([0-9]+|[0-9a-f]{7,40}\.\.[0-9a-f]{7,40})$ || ! "$side" =~ ^(backend|frontend)$ ]]; then
  echo "쓰는 법: make-reflect.sh <PR번호 | 앞커밋..뒤커밋> <backend|frontend>" >&2; exit 2
fi
# macOS에서 Xcode 라이선스에 동의하지 않으면 /usr/bin/git이 실패한다.
if [[ -x /Library/Developer/CommandLineTools/usr/bin/git ]]; then export PATH="/Library/Developer/CommandLineTools/usr/bin:$PATH"; fi

repo="repos/bmrdevteam/altsis"
root="$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
dir="${REFLECT_DIR:-${TMPDIR:-/tmp}/altsis-reflect}"
tree="$dir/$side"
mkdir -p "$dir"; cd "$root"

git fetch -q origin "+refs/heads/test-$side:refs/remotes/origin/test-$side"
if [[ "$what" == *..* ]]; then
  fork="$(git rev-parse --verify "${what%..*}^{commit}")"; head="$(git rev-parse --verify "${what#*..}^{commit}")"
  name="${head:0:9}"
  if ! git merge-base --is-ancestor "$fork" "$head"; then echo "앞 커밋이 뒤 커밋의 조상이 아닙니다: $what" >&2; exit 2; fi
else
  head="$(gh api "$repo/pulls/$what" --jq .head.sha)"; base="$(gh api "$repo/pulls/$what" --jq .base.sha)"
  git fetch -q origin "pull/$what/head" "$base"
  fork="$(git merge-base "$base" "$head")"; name="$what"
fi
branch="claude/reflect-$name-$side"; patch="$dir/$name-$side.patch"

# 앞서 만든 폴더를 치운다. 커밋하지 않은 변경이 있으면 git이 거절하고 여기서 멈춘다.
if [[ -d "$tree" ]]; then git worktree remove "$tree"; fi
git worktree prune

# 안내 문서는 화면(/guide)과 Alter가 함께 읽어 양쪽에 옮긴다.
if git diff --quiet "$fork" "$head" -- "$side" documentation; then echo "$what: $side 쪽을 바꾸지 않았습니다. 건너뜁니다."; exit 0; fi
# .nvmrc와 배포 파일도 함께 옮긴다. 화면 배포는 test-frontend에 있는 이 두 파일로 Node.js 버전을 정한다.
paths=("$side" documentation CLAUDE.md .nvmrc)
if [[ "$side" == backend ]]; then paths+=(.github); else paths+=(.github/workflows/test-frontend-pipeline.yml); fi
git diff --binary "$fork" "$head" -- "${paths[@]}" > "$patch"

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
  echo "FAILED: 패치가 하나도 얹히지 않았습니다. 시험 브랜치에 없는 파일을 고친 변경일 수 있으니, 그 파일을 만든 변경을 먼저 옮기세요(위 error 줄)."; exit 4
fi
if git diff --cached --quiet; then echo "이미 시험 브랜치에 들어 있습니다. 옮길 것이 없습니다."; exit 0; fi
git diff --cached --stat
