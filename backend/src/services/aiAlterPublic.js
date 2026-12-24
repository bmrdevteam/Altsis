/**
 * Domain-facing Alter surface.
 * Re-exports the existing Alter service modules so other services do not
 * import services/alter* directly. The symbols and behavior stay the same.
 * This file is the allowed seam, like services/aiSafety.js.
 */

export {
  attachmentsToSourceText,
  buildMultimodalUserContent,
  loadAlterImageParts,
  processAlterUpload,
  scopeAlterAttachments,
} from "./alterAttachments.js";

export { receiveAlterAttachment } from "./alterAttachmentUpload.js";

// 값이 끼는 단계 글(「초안 생성 진행: a/b명 완료」)에 다른 언어 화면용 종류를 붙이는 통로
export { say, saidOf } from "../alter/core/say.js";

export {
  ALTER_HOWTO_EXAMPLE_PROMPTS,
  ALTER_SAFETY_ETHICS,
  PAGE_TYPE_LABELS,
  buildAlterChatPageContext,
  buildAlterChatPageData,
  buildAlterChatSystemPrompt,
  buildBoardAlterSystemPrompt,
  detectAlterHowtoIntent,
  withAlterSafety,
} from "./alterCorePrompt.js";

export { retrieveAlterGuide } from "./alterGuideRetrieve.js";
export { buildAlterGuideLinks } from "./alterGuideLinks.js";
