export type FormDraftSendArgs = {
  pageType?: string;
  hasEditorApply?: boolean;
  writeMode?: "create" | "refine";
  hasText?: boolean;
  hasAttachments?: boolean;
  hasBlocks?: boolean;
};

/**
 * Off the form editor the message still goes to the server.
 * On the form pages a new draft never needs an open document: without the
 * editor, applying it saves a new form (formApplyPlan → target "create").
 * Only refine needs an open form, because it edits that form's blocks (#733).
 */
export const formDraftSendBlock = ({
  pageType,
  hasEditorApply = false,
  writeMode = "create",
  hasText = false,
  hasAttachments = false,
  hasBlocks = false,
}: FormDraftSendArgs): string | null => {
  if (pageType !== "form-editor") return null;
  if (!hasEditorApply && writeMode === "refine") {
    return "다듬을 양식을 먼저 열어 주세요. 새 양식을 만들려면 「새로 작성」을 고르세요.";
  }
  if (writeMode === "create" && !hasText && !hasAttachments) {
    return "초안에 쓸 정보를 입력하거나 파일을 첨부해 주세요.";
  }
  if (writeMode === "refine" && !hasBlocks && !hasText && !hasAttachments) {
    return "다듬을 양식이 없습니다. 에디터에 내용을 쓰거나 요청을 입력해 주세요.";
  }
  // 「해당 부분만 수정」은 어디를 어떻게 고칠지가 있어야 한다(#808).
  if (writeMode === "refine" && !hasText && !hasAttachments) {
    return "어느 부분을 어떻게 고칠지 적어 주세요(예: 연락처 칸 추가).";
  }
  return null;
};
