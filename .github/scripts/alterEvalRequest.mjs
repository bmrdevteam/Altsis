/**
 * 측정 요청 읽기(alter-eval 워크플로). 손 실행(workflow_dispatch)의 입력이나 이슈·PR 댓글 명령을 같은 꼴로 바꾼다.
 *
 *   /alter-eval                       baseline 전체
 *   /alter-eval set=newtools          다른 묶음
 *   /alter-eval only=a-1,b-2          고른 문제만
 *   /alter-eval failed                마지막 끝난 회차에서 떨어진 문제만(통과한 문제는 그 결과를 다시 씀)
 *
 * 댓글은 허용 계정(ALTER_EVAL_ALLOWED) 또는 저장소 OWNER·MEMBER만 쓸 수 있다. 하루 회차 수에 상한이 있다.
 * 댓글 글자는 값으로만 읽는다(정해진 낱말과 id 모양만 받는다).
 */

export const SETS = Object.freeze(["baseline", "newtools", "regress", "daybrief", "daybrief2", "haetsal"]);
export const DEFAULT_ALLOWED = Object.freeze(["devgoodway", "mrgoodway123"]);
export const DEFAULT_DAILY_CAP = 6;
const ID_RE = /^[a-z0-9][a-z0-9_-]{0,80}$/i;
const KST_MS = 9 * 60 * 60 * 1000;

/** 댓글 첫 줄의 명령. 명령이 아니면 null. */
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

/** 댓글 쓴 사람이 측정을 시작할 수 있는지. */
export const mayStart = ({ login, association, allowed = DEFAULT_ALLOWED }) =>
  allowed.map((a) => a.trim().toLowerCase()).filter(Boolean).includes(String(login || "").toLowerCase()) ||
  ["OWNER", "MEMBER"].includes(String(association || ""));

/** 한국 시각 오늘 0시(ISO). */
export const kstDayStartIso = (ms) => new Date(Math.floor((ms + KST_MS) / 86400000) * 86400000 - KST_MS).toISOString();

/** 오늘 이미 돈 회차 수(건너뛴 실행과 지금 실행은 빼고). */
export const countToday = (runs, { since, currentId }) =>
  runs.filter((r) => r.id !== currentId && r.created_at >= since && r.conclusion !== "skipped" && r.conclusion !== "cancelled").length;
