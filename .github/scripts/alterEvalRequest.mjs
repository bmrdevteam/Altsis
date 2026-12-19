/**
 * 측정 요청 읽기(alter-eval 워크플로). alter-eval-run 브랜치의 요청 파일 첫 줄을 손 실행 입력과 같은 꼴로 바꾼다.
 *
 *   /alter-eval                       baseline 전체
 *   /alter-eval set=newtools          다른 묶음
 *   /alter-eval only=a-1,b-2          고른 문제만
 *   /alter-eval failed                마지막 끝난 회차에서 떨어진 문제만(통과한 문제는 그 결과를 다시 씀)
 *   /alter-eval model=gpt-6-luna effort=high   이 회차에만 쓰는 모델·OpenAI 추론 강도(학원 설정은 그대로)
 *   /alter-eval tools=native           이 회차에만 쓰는 Gemini 도구 방식(native|fence, 서버 설정은 그대로, #2179)
 *   /alter-eval tier=upper             이 회차에서 upper로 선언한 초안 스킬을 학원 모델의 승급 모델로(services/aiModelTier.js, #2179)
 *   /alter-eval tier=upper upper=<모델>  승급 후보를 이 회차에만(관문 측정, 학원 모델과 같은 공급자)
 *   /alter-eval export=<회차 id>       새로 돌리지 않고 끝난 회차의 모든 답만 잠가 남긴다(잠근 답이 빠진 회차용)
 *
 * 하루 상한은 쓴 Alt로 센다(ALTER_EVAL_DAILY_ALT, 기본 600). 회차 수 상한(기본 12)은 되풀이만 막는다.
 * 2026-12-18 사용자: 횟수로만 세면 떨어진 문제 몇 개만 다시 재는 회차도 전체 회차와 같이 상한을 먹었다.
 * 요청 글자는 값으로만 읽는다(정해진 낱말과 id 모양만 받는다).
 */

export const SETS = Object.freeze(["baseline", "newtools", "regress", "daybrief", "daybrief2", "haetsal"]);
export const DEFAULT_DAILY_CAP = 20; // 12-19 오늘만(gpt-5.6-luna 승급·하이쿠 기본 측정), 끝나면 12로
/** 예전 상한(전체 6회 ≈ 840 Alt)보다 낮게, 전체 기준선 넷쯤. */
export const DEFAULT_DAILY_ALT = 1000; // 12-19 오늘만, 끝나면 600으로
/** 전체 기준선 한 회차(2026-12-18 61문제 137.74 Alt). 쓴 양을 모르는 회차는 이만큼으로 센다. */
export const FULL_RUN_ALT = 140;
const ID_RE = /^[a-z0-9][a-z0-9_-]{0,80}$/i;
/** 서버(services/aiRunOverride.js)가 받는 값과 같게 둔다. */
export const EFFORTS = Object.freeze(["none", "minimal", "low", "medium", "high", "xhigh", "max"]);
const MODEL_RE = /^[a-z0-9][a-z0-9._:-]{1,80}$/i;
/** 서버(services/aiRunOverride.js GEMINI_TOOL_MODES)와 같게 둔다. */
export const GEMINI_TOOLS = Object.freeze(["native", "fence"]);
/** 서버(services/aiRunOverride.js RUN_TIERS)와 같게 둔다. */
export const TIERS = Object.freeze(["upper"]);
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
    else if (key === "model" && MODEL_RE.test(value)) out.model = value;
    else if (key === "effort" && EFFORTS.includes(value)) out.effort = value;
    else if (key === "tools" && GEMINI_TOOLS.includes(value)) out.tools = value;
    else if (key === "tier" && TIERS.includes(value)) out.tier = value;
    else if (key === "upper" && MODEL_RE.test(value)) out.upper = value;
    else if (key === "export" && /^[a-f0-9]{24}$/.test(value)) out.exportRun = value;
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

/** 측정 로그에서 이 회차가 쓴 Alt: 진행 줄 「n/m · 통과 k · X Alt」의 마지막 값. 그 줄이 없으면 모델까지 가지 않은 것(0). */
export const altFromLog = (text) => {
  const all = [...String(text || "").matchAll(/\d+\/\d+ · \S+ \d+ · ([\d.]+) Alt/g)];
  return all.length ? Number(all[all.length - 1][1]) : 0;
};

/** 측정 없이 지난 회차 답만 내보낸 실행의 로그인지(alter-eval-run.mjs가 「답만 다시 내보냅니다.」를 찍음). 이런 실행은 회차를 먹지 않는다. */
export const exportOnlyLog = (text) => /답만 다시 내보냅니다\./.test(String(text || ""));

/** 시작 전 어림: 고른 문제는 문제당 3 Alt, 떨어진 문제만이면 40, 묶음 전체는 전체 기준선만큼. */
export const estimateAlt = (req = {}) => (req.exportRun ? 0 : req.only ? req.only.split(",").length * 3 : req.failedOnly ? 40 : FULL_RUN_ALT);

/** 오늘 쓴 Alt. altOf(run)이 null이면(진행 중·로그 못 읽음) 전체 기준선만큼 센다(상한이 느슨해지지 않게). */
export const spentToday = (runs, { since, currentId, altOf = () => null }) =>
  runs
    .filter((r) => r.id !== currentId && r.created_at >= since && r.conclusion !== "skipped" && r.conclusion !== "cancelled")
    .reduce((sum, r) => sum + (altOf(r) ?? FULL_RUN_ALT), 0);
