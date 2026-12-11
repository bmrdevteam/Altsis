/**
 * 에이전트 채점: 요청 말과 화면의 채점 시트로 채점할 응답을 고른다.
 * "엄다은 학생 채점" → 이름이 맞는 응답, 이름이 없으면 아직 비어 있는(미채점) 응답.
 * 확정된 응답은 고르지 않는다(화면처럼 확정 뒤에는 고칠 수 없다).
 */

export const AGENT_GRADE_MAX_ROWS = 30;

export const GRADE_WHERE =
  "채점은 평가 채점 화면에서 할 수 있습니다. 보드 → 활동 → 해당 양식의 기록(채점) 화면을 연 뒤 다시 요청해 주세요. 채점한 결과는 초안으로 채워지고, 저장·확정은 선생님이 합니다.";

const compact = (text) => String(text || "").replace(/\s+/g, "");

/**
 * @param {{ rows?: Array<{ rowId: string, name?: string, finalized?: boolean, empty?: boolean }> }} grading
 * @param {string} text 사용자 말과 모델이 넘긴 요청
 * @returns {{ rowIds: string[], names: string[], error?: string }}
 */
export const resolveGradingRows = (grading, text) => {
  const rows = Array.isArray(grading?.rows) ? grading.rows.filter((r) => r?.rowId) : [];
  const said = compact(text);
  const named = rows.filter((r) => {
    const name = compact(r.name);
    return name.length >= 2 && said.includes(name);
  });
  if (named.length) {
    const open = named.filter((r) => !r.finalized);
    const done = named.filter((r) => r.finalized).map((r) => r.name);
    if (!open.length) {
      return { rowIds: [], names: [], error: `${done.join(", ")} 학생의 평가는 이미 확정되어 다시 채점할 수 없습니다.` };
    }
    const pick = open.slice(0, AGENT_GRADE_MAX_ROWS);
    return { rowIds: pick.map((r) => r.rowId), names: pick.map((r) => r.name) };
  }
  const open = rows.filter((r) => !r.finalized);
  const wantsAll = /(전체|모두|모든|전원|다시)/.test(said);
  const pick = (wantsAll ? open : open.filter((r) => r.empty)).slice(0, AGENT_GRADE_MAX_ROWS);
  if (!pick.length) {
    return {
      rowIds: [],
      names: [],
      error: open.length
        ? "아직 채점하지 않은 응답이 없습니다. 다시 채점할 학생 이름을 알려 주세요."
        : "이 평가의 응답은 모두 확정되어 채점할 것이 없습니다.",
    };
  }
  return { rowIds: pick.map((r) => r.rowId), names: pick.map((r) => r.name) };
};
