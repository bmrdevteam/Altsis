import i18n from "i18n";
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
    return i18n.t("alter:send.openFormFirst");
  }
  if (writeMode === "create" && !hasText && !hasAttachments) {
    return i18n.t("alter:send.needInput");
  }
  if (writeMode === "refine" && !hasBlocks && !hasText && !hasAttachments) {
    return i18n.t("alter:send.noFormToRefine");
  }
  // 「해당 부분만 수정」은 어디를 어떻게 고칠지가 있어야 한다(#808).
  if (writeMode === "refine" && !hasText && !hasAttachments) {
    return i18n.t("alter:send.sayWhatToFix");
  }
  return null;
};
