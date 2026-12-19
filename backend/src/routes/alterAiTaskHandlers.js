/**
 * AI 작업 요청 HTTP(2026-12-19). 업무 로직은 services/alterAiTask.js에 있다.
 * - POST /ai/alter/ai-task/:messageId/answer  body { text } — 「답변 가져오기」: 붙인 답변을 그 요청의 초안 카드로 놓는다.
 *   채팅 입력 한도(8,000자)보다 긴 문서 답변을 받으려고 턴과 따로 둔다. 모델은 부르지 않는다.
 */
import { toPublicAlterError } from "../alter/core/errors.js";
import { ANSWER_MAX } from "../alter/aiTask/answer.js";
import { logger } from "../log/logger.js";
import { markAnswered, ownAssistantMessage, readAiTaskAnswer } from "../services/alterAiTask.js";
import { appendAlterTurnOrStartNew } from "../services/alterConversations.js";

const fail = (res, status, message) => res.status(status).send({ code: status === 404 ? "NOT_FOUND" : "INVALID_INPUT", message });

/** @route POST /ai/alter/ai-task/:messageId/answer */
export const answer = async (req, res) => {
  try {
    const text = typeof req.body?.text === "string" ? req.body.text : "";
    if (!text.trim()) return fail(res, 400, "가져올 답변이 비어 있어요. 앱의 답변을 복사한 뒤 다시 눌러 주세요.");
    if (text.length > ANSWER_MAX) return fail(res, 400, `답변이 너무 길어요(${ANSWER_MAX.toLocaleString("ko-KR")}자까지).`);
    const found = await ownAssistantMessage(req.user.academyId, req.user, req.params.messageId);
    if (!found?.msg?.aiTask) return fail(res, 404, "이 대화에서 AI 작업 요청을 찾지 못했어요.");
    const read = await readAiTaskAnswer({ academyId: req.user.academyId, user: req.user, task: found.msg.aiTask, text, schoolId: found.conv.school });
    if (read.error) return fail(res, 400, read.error);
    const { result } = read;
    const saved = await appendAlterTurnOrStartNew({
      academyId: req.user.academyId,
      userId: req.user._id,
      seasonId: String(found.conv.season || ""),
      conversationId: String(found.msg.conversation),
      userMessage: `AI 작업 답변 가져오기 (${text.trim().length.toLocaleString("ko-KR")}자)`,
      assistantMessage: result.text,
      skill: result.skill,
      draft: result.draft,
      confirmation: result.confirmation || null,
    });
    await markAnswered(req.user.academyId, found.msg._id);
    return res.status(200).send({ conversationId: String(saved?.conversation?._id || ""), messages: saved?.messages || [] });
  } catch (err) {
    const pub = toPublicAlterError(err);
    if (pub.status >= 500) logger.error(`alter ai task answer: ${err?.message}`);
    return res.status(pub.status).send({ code: pub.code, message: pub.message });
  }
};
