/**
 * 화면 밖에서 만든 강의계획서 초안을 저장하는 확인 카드를 만든다(dispatch 저장 단계, registerDispatchSaver).
 *
 * 수업 개설·수정 화면에서 만든 초안은 지금처럼 「전체에 반영」으로 화면에 넣고 화면에서 저장한다. 그 화면은 고친 내용을
 * 들고 있다가 통째로 저장하므로, 여기서 따로 저장하면 화면 저장이 덮는다. 그래서 화면 밖(서버가 문맥을 만든 초안)에서만
 * 초안 항목을 save_syllabus_info 입력으로 바꿔 그 쓰기 도구의 확인 카드(권한·양식·덮어쓰기 검사)를 낸다.
 */

import { proposeWrite } from "../writeConfirm.js";
import saveSyllabusInfo from "../defs/saveSyllabusInfo.tool.js";

/** 초안 → 저장 입력. 빈 값은 뺀다. */
export const syllabusDraftToInput = (draft = {}, page = {}) => {
  const entries = (Array.isArray(draft.items) ? draft.items : [])
    .map((item) => ({ field: String(item?.field || "").trim(), value: String(item?.value ?? "").trim() }))
    .filter((item) => item.field && item.value);
  return {
    course: String(page.syllabusId || page.classTitle || ""),
    entries,
    ...(page.fillEmptyOnly === false ? { overwrite: true } : {}),
  };
};

/**
 * @returns {Promise<{ confirmation?: object, line: string }>}
 */
export const saveSyllabusDraft = async ({ ctx, draft }, propose = proposeWrite) => {
  const page = ctx?.pageContext || {};
  if (!page.fromServer) return { line: "" };
  const input = syllabusDraftToInput(draft, page);
  if (!input.course || !input.entries.length) return { line: "" };
  const result = await propose(saveSyllabusInfo, ctx, input);
  const where = page.classTitle ? `「${page.classTitle}」 강의계획서` : "강의계획서";
  if (result?.confirmation) {
    return {
      confirmation: result.confirmation,
      line: ` 아직 저장하지 않았습니다. 초안을 읽어 보고 확인 카드를 누르면 ${where}에 저장됩니다. 고칠 곳이 있으면 말해 주시거나 수업 수정 화면에서 고친 뒤 저장하세요.`,
    };
  }
  return {
    line: ` ${where}에는 아직 넣지 않았습니다(${String(result?.summary || "저장 카드를 만들 수 없음").slice(0, 160)}). 수업 수정 화면에서 초안을 옮겨 저장하세요.`,
  };
};
