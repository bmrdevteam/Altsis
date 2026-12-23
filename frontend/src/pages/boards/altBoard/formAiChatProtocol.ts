/**
 * 양식 AI 챗봇이 서버와 주고받는 글의 약속. 화면 문구가 아니라 AI에게 보내고 대화에 저장되는 글이라
 * 화면 언어와 상관없이 한국어로 둔다(서버 services/formAiChat.js의 기본 요청과 같은 글자).
 */
import { TAIChatAttachment } from "types/aiChat";

/** 피드백 스킬에서 말을 적지 않고 보낼 때의 요청 */
export const DEFAULT_FEEDBACK_REQUEST = "이 작성 중인 답을 루브릭에 맞게 피드백해 주세요.";

/** 첨부가 있는 말풍선에서는 서버가 본문에 붙인 「[첨부: …]」 표시를 뺀다 */
export const visibleMessageText = (content: string, attachments?: TAIChatAttachment[]) => {
  if (!attachments?.length) return content;
  return content.replace(/\[첨부:\s*[^\]]+\]/g, "").trim();
};
