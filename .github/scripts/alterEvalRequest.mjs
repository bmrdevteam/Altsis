/**
 * 측정 요청 읽기(alter-eval 워크플로). alter-eval-run 브랜치의 요청 파일 첫 줄을 손 실행 입력과 같은 꼴로 바꾼다.
 *
 *   /alter-eval                       baseline 전체
 *   /alter-eval set=newtools          다른 묶음
 *   /alter-eval only=a-1,b-2          고른 문제만
 *   /alter-eval failed                마지막 끝난 회차에서 떨어진 문제만(통과한 문제는 그 결과를 다시 씀)
 *
 * 하루 회차 수에 상한이 있다. 요청 글자는 값으로만 읽는다(정해진 낱말과 id 모양만 받는다).
 */

export const SETS = Object.freeze(["baseline", "newtools", "regress", "daybrief", "daybrief2", "haetsal"]);
export const DEFAULT_DAILY_CAP = 6;
const ID_RE = /^[a-z0-9][a-z0-9_-]{0,80}$/i;
const KST_MS = 9 * 60 * 60 * 1000;

/** 요청 첫 줄의 명령. 명령이 아니면 null. */
export const parseCommand = (body) => {
  const first = String(body || "").trim().split(/\r?\n/)[0].trim();
  const m = /^\/alter-eval(?:\s+(.*))?$/.exec(first);
  if (!m) return null;
  const out = { set: "baseline", only: "", failedOnly: false, errors: [] };
  for (const word of String(m[1] || "").split(/\s+/).filter(Boolean)) {
    const [key, value = ""] = word.split("=");
    if (key === "set" && SETS.includes(value)) out.set = value;
    else if (key === "only" && value.split(",").every((id) => ID_RE.test(id))) out.only = value;
    else if (key === "failed" && !value) out.failedOnly = true;
    else out.errors.push(word.slice(0, 40));
  }
  return out;
};

/** 한국 시각 오늘 0시(ISO). */
export const kstDayStartIso = (ms) => new Date(Math.floor((ms + KST_MS) / 86400000) * 86400000 - KST_MS).toISOString();

/** 오늘 이미 돈 회차 수(건너뛴 실행과 지금 실행은 빼고). measured(run)가 false인 실행(상한·요청 오류로 측정 단계를 건너뜀)도 뺀다. */
export const countToday = (runs, { since, currentId, measured = () => true }) =>
  runs.filter((r) => r.id !== currentId && r.created_at >= since && r.conclusion !== "skipped" && r.conclusion !== "cancelled" && measured(r)).length;

export const MEASURE_STEP = "측정";

/**
 * 실행의 job 목록(GET .../runs/:id/jobs의 jobs)에서 측정 단계가 실제로 돌았는지. 상한에 걸려 멈춘 실행도 job은 success로 끝나
 * 상한을 먹었다(2026-12-18: 측정 4회·로그인 실패 2회·상한 거절 1회로 7). 측정 단계가 skipped면 세지 않는다.
 * 아직 그 단계까지 가지 않은 실행(진행 중)과 job을 못 읽은 경우는 센다(상한이 느슨해지지 않게).
 */
export const measureRan = (jobs) => {
  const step = (Array.isArray(jobs) ? jobs : []).flatMap((job) => job?.steps || []).find((one) => one?.name === MEASURE_STEP);
  return !step || step.conclusion !== "skipped";
};
