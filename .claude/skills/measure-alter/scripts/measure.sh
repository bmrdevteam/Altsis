#!/usr/bin/env bash
# Alter 측정을 시작하고 결과를 받는다.
#   measure.sh start "<요청 글>" "<메모>"   alter-eval-run 브랜치의 요청 파일을 바꿔 올리고 회차 번호를 찍는다
#   measure.sh wait <회차 번호> <이름>       끝날 때까지 기다려 <이름>.log, <이름>.json을 만들고 요약을 찍는다
# 작업 폴더는 ALTER_EVAL_DIR(기본: ~/.altsis-alter-eval). 개인 열쇠도 여기 둔다. 저장소 안에 두지 않는다.
set -euo pipefail

repo="repos/bmrdevteam/altsis"
here="$(cd "$(dirname "$0")" && pwd)"
root="$(git -C "$here" rev-parse --show-toplevel)"
dir="${ALTER_EVAL_DIR:-$HOME/.altsis-alter-eval}"
tree="$dir/run"
mkdir -p "$dir"; chmod 700 "$dir"

# 서버에 실제로 올라가는 중인 배포(「모으기」를 지난 것).
deploying() {
  local run
  for run in $(gh api "$repo/actions/runs?branch=test-backend&per_page=20" --jq '.workflow_runs[]|select(.name=="test-backend-pipeline" and .status!="completed")|.id'); do
    gh api "$repo/actions/runs/$run/jobs" --jq '.jobs[]|select(.name=="모으기" and .conclusion=="success")|"배포 '"$run"'"'
  done
}

# 측정 통로는 여러 작업이 함께 쓴다. 도는 회차 하나와 기다리는 회차 하나만 들어가고, 셋째가 들어오면 기다리던 것이 취소된다
# (2026-12-26: 다른 작업의 측정을 밀어냈다). 그래서 끝나지 않은 회차가 없을 때만 올린다.
wait_turn() {
  local busy said=""
  for _ in $(seq 1 240); do
    busy="$(gh api "$repo/actions/runs?branch=alter-eval-run&per_page=20" --jq '[.workflow_runs[]|select(.name=="alter-eval" and .status!="completed")|.id]|join(" ")')" || busy="확인 못 함"
    # 시험 서버가 지금 다시 켜지는 중이면 측정이 끊긴다. 모으는 중인 배포는 측정이 끝나기를 기다리므로 비켜 주지 않아도 된다.
    [[ -n "$busy" ]] || busy="$(deploying)" || busy="확인 못 함"
    [[ -z "$busy" ]] && return 0
    [[ -n "$said" ]] || { echo "앞 회차가 끝나기를 기다립니다: $busy" >&2; said=1; }
    sleep 30
  done
  echo "두 시간을 기다려도 앞 회차가 끝나지 않았습니다: $busy" >&2; exit 1
}

# 요청 파일을 바꿔 올린다. 그사이 다른 측정이 올라갔으면 1.
put_request() {
  local request="$1" memo="$2" tip
  git -C "$root" fetch -q origin alter-eval-run || return 1
  tip="$(git -C "$root" rev-parse FETCH_HEAD)" || return 1
  if [[ ! -e "$tree/.git" ]]; then git -C "$root" worktree prune; git -C "$root" worktree add -q --detach "$tree" "$tip" || return 1; fi
  git -C "$tree" checkout -q --detach "$tip" || return 1
  openssl pkey -in "$dir/priv.pem" -pubout -out "$tree/.github/alter-eval-pubkey.pem" || return 1
  printf '/alter-eval %s\n# %s (%s)\n' "$request" "$memo" "$(date -u +%FT%TZ)" > "$tree/.github/alter-eval-request"
  git -C "$tree" add .github/alter-eval-request .github/alter-eval-pubkey.pem || return 1
  git -C "$tree" commit -q -m "측정: ${memo:-$request}" || return 1
  git -C "$tree" push -q origin HEAD:alter-eval-run
}

start() {
  local request="$1" memo="${2:-}"
  if [[ -z "$request" || "$request$memo" == *$'\n'* ]]; then echo "요청 글과 메모는 한 줄로 주세요." >&2; exit 2; fi
  if [[ "$request" =~ only=([[:space:]]|$) ]]; then echo "only= 뒤에 문제 이름이 없습니다." >&2; exit 2; fi
  if [[ ! -f "$dir/priv.pem" ]]; then
    (umask 077; openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:3072 -out "$dir/priv.pem" 2>/dev/null)
  fi
  # 같은 작업 폴더에서 둘을 함께 시작하면 앞엣것이 회차를 만든 뒤에 다음 것이 차례를 본다(2026-12-27: 동시에 올리다 하나가 거절됨).
  exec 9>"$dir/start.lock"; flock 9
  # 다른 작업이 먼저 올렸으면 그 회차가 끝난 뒤 다시 올린다.
  local sent=""
  for _ in 1 2 3 4 5; do
    wait_turn
    if put_request "$request" "$memo"; then sent=1; break; fi
    echo "다른 측정이 먼저 올라가 다시 기다립니다" >&2; sleep 10
  done
  [[ -n "$sent" ]] || { echo "요청을 올리지 못했습니다." >&2; exit 1; }
  cd "$tree"
  local sha run=""; sha="$(git rev-parse HEAD)"
  for _ in $(seq 1 18); do
    run="$(gh api "$repo/actions/runs?head_sha=$sha" --jq '[.workflow_runs[]|select(.name=="alter-eval")][0].id // empty')"
    if [[ -n "$run" ]]; then echo "회차 $run"; return; fi
    sleep 10
  done
  echo "회차를 찾지 못했습니다. 커밋 $sha의 Actions를 확인하세요." >&2; exit 1
}

wait_run() {
  local run="$1" name="$2" job
  if [[ ! "$run" =~ ^[0-9]+$ || ! "$name" =~ ^[A-Za-z0-9._-]+$ ]]; then echo "쓰는 법: measure.sh wait <회차 번호> <이름>" >&2; exit 2; fi
  until [[ "$(gh api "$repo/actions/runs/$run" --jq .status 2>/dev/null)" == completed ]]; do sleep 20; done
  if [[ "$(gh api "$repo/actions/runs/$run" --jq .conclusion)" == cancelled ]]; then echo "취소됨: 뒤에 온 측정에 밀려 재지 않았습니다. 다시 시작하세요." >&2; exit 3; fi
  sleep 5
  job="$(gh api "$repo/actions/runs/$run/jobs" --jq '.jobs[0].id')"
  gh api "$repo/actions/jobs/$job/logs" | sed 's/^[^ ]* //' > "$dir/$name.log"
  echo "결론: $(gh api "$repo/actions/runs/$run" --jq .conclusion)"
  if grep -q '^SEALED ' "$dir/$name.log"; then
    node "$here/open.mjs" "$dir/$name.log" "$dir/priv.pem" "$dir/$name.json" && echo "답 원문: $dir/$name.json"
  else
    echo "잠긴 답이 없습니다. 요청 오류나 도는 회차 때문에 재지 않았을 수 있습니다: $dir/$name.log"
  fi
  grep -v '^SEALED ' "$dir/$name.log" | grep -E '통과 \*\*|비용:|모델:|이 회차에만|응답 시간|업무별|문제군별|^- `|::error|상한' | cut -c1-420 || true
}

case "${1:-}" in
  start) start "${2:-}" "${3:-}" ;;
  wait) wait_run "${2:-}" "${3:-}" ;;
  *) sed -n '2,5p' "$0" >&2; exit 2 ;;
esac
