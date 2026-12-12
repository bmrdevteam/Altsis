/**
 * 열린 편집기가 초안 종류를 정한다(#814).
 * 활동 편집 화면에서 "설문에 문항 추가"를 양식(form-draft)으로 만들면 카드의 「양식에 반영」이
 * 넣을 곳이 없어 아무 일도 하지 않았다. 화면의 편집기가 받는 초안 스킬로 바꾼다.
 */

/**
 * 화면 편집기 → 그 편집기가 받는 초안 스킬, 그리고 그 스킬로 바꿔 읽을 초안 스킬.
 * 양식 편집 화면에서 "활동 만들어 줘"는 보드에 새로 만드는 일이라 바꾸지 않는다(activity-draft가 create_activity로 보냄).
 */
const EDITOR_DRAFT = { activity: { own: "activity-draft", swaps: ["form-draft"] } };

/**
 * @param {{ skillId?: string }} input use_skill 입력(또는 { skillId })
 * @param {{ pageType?: string } | null} pageContext
 */
export const screenDraftSkill = (input = {}, pageContext = null) => {
  const editor = EDITOR_DRAFT[String(pageContext?.pageType || "")];
  if (!editor || !editor.swaps.includes(input?.skillId)) return input;
  return { ...input, skillId: editor.own };
};

