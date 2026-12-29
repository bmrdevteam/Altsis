/**
 * 학생 기록 초안이 나오면 그 초안을 저장하는 확인 카드를 만든다(dispatch 저장 단계, registerDispatchSaver).
 *
 * 2026-12-12까지 archive-draft의 카드는 "반영"(before_apply)이었고 누르면 학생 기록 화면의 칸만 채웠다.
 * 화면 밖에서는 반영할 곳도 없었다. 이제 초안 행을 save_student_records 입력으로 바꿔 그 쓰기 도구의 확인 카드
 * (항목 권한·칸 종류·덮어쓰기 검사를 거친)를 낸다. 카드를 만들 수 없으면 이유를 한 줄로 돌려주고 예전 반영 카드로 남는다.
 */

import saveStudentRecords from "../defs/saveStudentRecords.tool.js";
import { proposeWrite } from "../writeConfirm.js";

/** 초안 → 저장 입력. 학생은 초안 행의 사용자 _id, 빈 값은 뺀다. */
export const archiveDraftToInput = (draft = {}, label = "") => {
  const rows = Array.isArray(draft.rows) ? draft.rows : [];
  const entries = [];
  for (const row of rows) {
    const student = String(row?.studentId || "").trim() || String(row?.studentName || "").trim();
    if (!student) continue;
    for (const [field, value] of Object.entries(row?.values || {})) {
      const text = String(value ?? "").trim();
      if (text) entries.push({ student, field, value: text });
    }
  }
  return {
    item: String(label || ""),
    entries,
    ...(draft.fillEmptyOnly === false ? { overwrite: true } : {}),
  };
};

/**
 * @returns {Promise<{ confirmation?: object, line: string }>}
 */
export const saveArchiveDraft = async ({ ctx, draft }, propose = proposeWrite) => {
  const label = String(ctx?.pageContext?.archiveLabel || ctx?.pageContext?.label || "");
  const input = archiveDraftToInput(draft, label);
  if (!input.item || !input.entries.length) return { line: "" };
  const result = await propose(saveStudentRecords, ctx, input);
  const where = `학생 기록 「${label}」`;
  if (result?.confirmation) {
    return {
      confirmation: result.confirmation,
      line: ` 아직 저장하지 않았습니다. 초안을 읽어 보고 확인 카드를 누르면 ${where}에 저장됩니다.`,
    };
  }
  return {
    line: ` ${where}에는 아직 넣지 않았습니다(${String(result?.summary || "저장 카드를 만들 수 없음").slice(0, 160)}). 학생 기록 화면에서 항목을 열고 초안을 넣어 저장하세요.`,
  };
};
