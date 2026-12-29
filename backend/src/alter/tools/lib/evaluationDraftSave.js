/**
 * 세특·평가 초안이 나오면 그 초안을 저장하는 확인 카드를 만든다(dispatch 저장 단계, registerDispatchSaver).
 *
 * 2026-12-12까지 evaluation-draft의 카드는 "반영"(before_apply)이었고 누르면 아무것도 저장하지 않았다.
 * 교사는 「평가 표에 넣기」로 평가 화면을 열어 다시 저장해야 했다. 이제 초안 행을 save_course_evaluations 입력으로 바꿔
 * 그 쓰기 도구의 확인 카드(권한·양식·덮어쓰기 검사를 거친)를 낸다. 카드를 만들 수 없으면(권한 없음, 넣을 칸 없음)
 * 이유를 한 줄로 돌려주고 dispatch는 예전 반영 카드로 남는다.
 */

import { proposeWrite } from "../writeConfirm.js";
import saveCourseEvaluations from "../defs/saveCourseEvaluations.tool.js";

/** 초안 → 저장 입력. 빈 값은 뺀다. 학생은 학번이 있으면 학번, 없으면 이름. */
export const evaluationDraftToInput = (draft = {}) => {
  const rows = Array.isArray(draft.rows) ? draft.rows : [];
  const entries = [];
  for (const row of rows) {
    const student = String(row?.studentId || "").trim() || String(row?.studentName || "").trim();
    if (!student) continue;
    for (const [label, value] of Object.entries(row?.values || {})) {
      const text = String(value ?? "").trim();
      if (text) entries.push({ student, label, value: text });
    }
  }
  return {
    course: String(draft.syllabusId || draft.classTitle || ""),
    entries,
    ...(draft.fillEmptyOnly === false ? { overwrite: true } : {}),
  };
};

/**
 * @returns {Promise<{ confirmation?: object, line: string }>}
 */
export const saveEvaluationDraft = async ({ ctx, draft }, propose = proposeWrite) => {
  const input = evaluationDraftToInput(draft);
  if (!input.course || !input.entries.length) return { line: "" };
  const result = await propose(saveCourseEvaluations, ctx, input);
  const where = draft.classTitle ? `「${draft.classTitle}」 평가 표` : "평가 표";
  if (result?.confirmation) {
    return {
      confirmation: result.confirmation,
      line: ` 아직 저장하지 않았습니다. 초안을 읽어 보고 확인 카드를 누르면 ${where}에 저장됩니다. 고칠 곳이 있으면 「평가 표에 넣기」로 화면에서 고친 뒤 저장하세요.`,
    };
  }
  return {
    line: ` ${where}에는 아직 넣지 않았습니다(${String(result?.summary || "저장 카드를 만들 수 없음").slice(0, 160)}). 「평가 표에 넣기」를 누르면 평가 화면이 열리며 채워지고, 저장은 화면에서 합니다.`,
  };
};
