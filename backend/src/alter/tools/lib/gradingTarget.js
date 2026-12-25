/**
 * 에이전트 채점: 요청 말과 화면의 채점 시트로 채점할 응답을 고른다.
 * "엄다은 학생 채점" → 이름이 맞는 응답, 이름이 없으면 아직 비어 있는(미채점) 응답.
 * 확정된 응답은 고르지 않는다(화면처럼 확정 뒤에는 고칠 수 없다).
 */

import { wantsRegrade } from "../../routing/rules/grading.js";

export const AGENT_GRADE_MAX_ROWS = 30;

export const GRADE_WHERE =
  "채점 화면이 열려 있지 않아 화면에 초안을 채우지 못합니다. 평가 활동 응답은 grade_responses로 채점하세요: grades 없이 불러 기준과 학생 답을 읽고, 학생·문항별 점수(루브릭이면 수준)·코멘트를 넣어 다시 부르면 확인 카드로 저장합니다. 확정은 선생님이 채점 화면에서 합니다.";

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

/**
 * 채점 스킬 문맥(dispatch registerDispatchContext "assessment-grade"). 규칙 분기(「채점해 줘」)와 use_skill이 같은 길을 탄다.
 * 예전에는 use_skill만 응답을 골랐고, 규칙 분기는 응답 id 없이 실행기에 닿아 「채점을 만들지 못했습니다. 입력값을 확인해
 * 주세요.」로 끝났다(#2753 응답 1건 활동). 이제 고른 응답이 없으면 화면의 채점 시트에서 고르고, 채점 화면이 아니면 멈춰
 * 모델 고리가 grade_responses로 하게 한다(NEED_CONTEXT).
 */
export const resolveGradingContext = ({ ctx, request = "" }) => {
  const page = ctx?.pageContext || {};
  const chosen = (Array.isArray(page.rowIds) && page.rowIds.length) || page.rowId;
  if (page.pageType === "assessment-grade" && page.formId && chosen) return null; // 패널에서 고른 응답
  const grading = page.grading;
  if (!grading?.formId) return { stop: GRADE_WHERE };
  const said = `${ctx?.userMessage ?? ctx?.message ?? ""} ${request}`;
  const pick = resolveGradingRows(grading, said);
  if (pick.error) return { stop: pick.error };
  const drafts = grading.currentDrafts || {};
  const who = pick.names.filter(Boolean);
  return {
    ctx: {
      ...ctx,
      pageContext: {
        ...page,
        pageType: "assessment-grade",
        formId: grading.formId,
        formTitle: grading.formTitle || "",
        rowId: pick.rowIds[0],
        rowIds: pick.rowIds,
        fillEmptyOnly: !wantsRegrade(ctx?.userMessage ?? ctx?.message),
        currentDrafts: Object.fromEntries(pick.rowIds.filter((id) => drafts[id]).map((id) => [id, drafts[id]])),
      },
    },
    request: `${request} (대상: ${who.length ? who.slice(0, 5).join(", ") : `${pick.rowIds.length}명`}${who.length > 5 ? ` 외 ${who.length - 5}명` : ""})`,
  };
};
