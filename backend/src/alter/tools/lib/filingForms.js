/**
 * 내가 낼 수 있는 보드 양식(신청서·기안·결재 양식) 목록. find_my_form과 응답 초안의 화면 밖 안내가 같이 쓴다.
 * 범위와 권한은 보드 할 일과 같은 로더(schoolTodos)와 서버가 제출을 막는 판정(canRespondForm)을 그대로 쓴다.
 *
 * 2026-12-17 44R: 문서 화면에서 「결재 초안 만들어 줘」에 응답 화면 밖 안내만 받은 모델이 「결재 양식을 열어 달라」고
 * 사용자에게 떠넘겼는데, 그 학교에는 낼 수 있는 결재 양식이 없었다. 있는 양식과 없다는 사실을 코드가 세어 준다.
 */
import { loadAccessibleAltBoardFormsContext } from "../../../services/schoolTodos.js";
import { canRespondForm } from "../../../services/altForms.js";

const idText = (value) => String(value?._id ?? value ?? "");
export const hasApproval = (form) => (form?.fields || []).some((field) => field?.type === "approval");
/** 보호자가 확인하는 칸이 있는 양식은 학생이 내는 것이다. 교사의 기안을 여기에 넣지 않는다. */
export const isFamilyForm = (form) => (form?.fields || []).some((field) => String(field?.label || "").includes("보호자"));

/** @returns {Promise<Array<{ form: object, board: object, check: { allowed: boolean, message?: string } }>>} 멤버인 양식(지금 낼 수 없는 것 포함) */
export const loadFilingPairs = async (ctx) => {
  const load = ctx.deps?.loadAccessibleAltBoardFormsContext || loadAccessibleAltBoardFormsContext;
  const seasonId = String(ctx.seasonId || ctx.season?._id || "") || null;
  const found = await load(ctx.academyId, ctx.school, ctx.user, seasonId);
  const boards = new Map((found?.boards || []).map((board) => [idText(board), board]));
  const now = ctx.now instanceof Date ? ctx.now : new Date();
  return (found?.forms || [])
    .filter((form) => form.kind !== "app")
    .map((form) => ({ form, board: boards.get(idText(form.board)) }))
    .filter((pair) => pair.board)
    .map((pair) => ({ ...pair, check: canRespondForm(pair.form, pair.board, ctx.user, now, found?.schoolRole || null, found?.timeZone) }))
    .filter((pair) => pair.check.allowed || pair.check.message !== "이 양식의 멤버가 아닙니다.");
};

/** 응답 화면 밖에서 응답 초안을 부탁받았을 때 모델에게 줄 사실 한 줄. 읽지 못하면 "". */
export const filingFormsLine = async (ctx = {}) => {
  if (!ctx.school || !ctx.user || !ctx.academyId) return "";
  try {
    const open = (await loadFilingPairs(ctx)).filter((pair) => pair.check.allowed);
    const approvals = open.filter((pair) => hasApproval(pair.form));
    if (!open.length) {
      return " 사실(코드가 셈): 지금 이 사용자가 낼 수 있는 보드 양식이 하나도 없습니다(결재 칸이 있는 양식도 없음). 양식이나 화면을 열어 달라고 하지 말고, 응답(결재·신청) 초안을 쓸 양식이 없다고 먼저 말한 뒤 담당 선생님께 보드에 양식을 열어 달라고 하거나 내용을 문서 초안(write_document)으로 쓰는 길을 제안하세요.";
    }
    const names = (list) => list.slice(0, 5).map((pair) => `「${String(pair.form.title || "").slice(0, 40)}」`).join(", ");
    const approvalText = approvals.length
      ? ` 그중 결재 칸이 있는 양식 ${approvals.length}개: ${names(approvals)}.`
      : " 그중 결재 칸이 있는 양식은 없습니다(결재 초안을 쓸 곳이 없음).";
    return ` 사실(코드가 셈): 지금 낼 수 있는 보드 양식 ${open.length}개: ${names(open)}${open.length > 5 ? " 등" : ""}.${approvalText} 요청에 양식 이름이 없으면 이 이름으로 find_my_form을 부르거나 어느 양식인지 물으세요.`;
  } catch {
    return "";
  }
};
