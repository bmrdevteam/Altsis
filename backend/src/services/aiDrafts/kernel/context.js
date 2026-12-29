/**
 * 첨부·이미지 맥락 도우미.
 * aiSkills.js에서 옮겨 온 초안 스킬 공용 커널(#874). 동작은 옮기기 전과 같다.
 */
import { AI_ERRORS, truncateText } from "../../aiPromptPolicy.js";
import { attachmentsToSourceText } from "../../aiAlterPublic.js";

export const IMAGE_HINT =
  "첨부 이미지가 있으면 내용을 참고하세요. 이미지에서 읽은 내용이 불명확하면 추측하지 말고 표시하세요.";

export const hasImageAttachments = (context = {}) =>
  Array.isArray(context.attachments) &&
  context.attachments.some((a) => a?.kind === "image" && a?.key);

export const mergeContextSourceText = (context = {}, extra = "", limit) => {
  const merged = [
    String(context.sourceText || "").trim(),
    attachmentsToSourceText(context.attachments),
    String(extra || "").trim(),
  ]
    .filter(Boolean)
    .join("\n\n");
  return truncateText(merged, limit);
};

export const modelSupportsVision = (modelName) => {
  const m = String(modelName || "").toLowerCase();
  if (!m) return false;
  if (m.includes("gpt-3.5") || m.includes("text-davinci")) return false;
  if (m.includes("o1-mini") || m.includes("o1-preview")) return false;
  if (m.includes("claude-instant")) return false;
  return true;
};

export const assertVisionIfNeeded = (modelName, context) => {
  if (!hasImageAttachments(context)) return;
  if (modelSupportsVision(modelName)) return;
  const err = new Error(
    "현재 AI 모델은 이미지를 읽을 수 없습니다. 텍스트·PDF를 첨부하거나 비전 지원 모델로 바꿔 주세요."
  );
  err.status = 400;
  err.code = AI_ERRORS.GENERATION_FAILED;
  throw err;
};
