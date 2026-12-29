/**
 * AI 작업 요청 HTTP(2026-12-19). 업무 로직은 services/alterAiTask.js에 있다.
 * - POST /ai/alter/ai-task/:messageId/answer  body { text } 또는 { image: data URL } — 「답변 가져오기」: 받은 답을 그 요청의 초안 카드(그림은 그림)로 놓는다.
 *   채팅 입력 한도(20,000자)보다 긴 문서 답변을 받으려고 턴과 따로 둔다. 모델은 부르지 않는다. 채팅에 붙인 답도 화면이 이리로 보낸다.
 *   끝이 잘려 온 웹 문서면 answered: false(앞부분을 두고 이어 받은 답을 붙인다).
 */
import { toPublicAlterError } from "../alter/core/errors.js";
import { ANSWER_MAX, tooLongText } from "../alter/aiTask/answer.js";
import { importLine } from "../alter/aiTask/request.js";
import { schoolPlace } from "../alter/core/place.js";
import { logger } from "../log/logger.js";
import { requestTimeZone } from "../services/academyTimeZone.js";
import { ownAssistantMessage, readAiTaskAnswer, recordAnswer } from "../services/alterAiTask.js";
import { appendAlterTurnOrStartNew, withPreviewUrls } from "../services/alterConversations.js";

const fail = (res, status, message) => res.status(status).send({ code: status === 404 ? "NOT_FOUND" : "INVALID_INPUT", message });

/** @route POST /ai/alter/ai-task/:messageId/answer */
export const answer = async (req, res) => {
  try {
    const text = typeof req.body?.text === "string" ? req.body.text : "";
    const image = typeof req.body?.image === "string" ? req.body.image : ""; // 그림 일: data URL
    if (!text.trim() && !image) return fail(res, 400, "가져올 답변이 비어 있어요. 앱의 답변을 복사한 뒤 다시 눌러 주세요.");
    if (text.length > ANSWER_MAX) return fail(res, 400, tooLongText(text.length));
    const found = await ownAssistantMessage(req.user.academyId, req.user, req.params.messageId);
    if (!found?.msg?.aiTask) return fail(res, 404, "이 대화에서 AI 작업 요청을 찾지 못했어요.");
    const read = await readAiTaskAnswer({ academyId: req.user.academyId, user: req.user, task: found.msg.aiTask, text, image, schoolId: found.conv.school, partial: found.msg.aiTaskPartial, replay: found.msg.aiTaskReplay, conversationId: found.msg.conversation, timeZone: await requestTimeZone(req) });
    if (read.error) return fail(res, 400, read.error);
    const { result } = read;
    const saved = await appendAlterTurnOrStartNew({
      academyId: req.user.academyId,
      userId: req.user._id,
      seasonId: found.conv.season ? String(found.conv.season) : schoolPlace(found.conv.school),
      conversationId: String(found.msg.conversation),
      userMessage: importLine({ image: Boolean(image), length: text.trim().length }), // 다음 요청이 선생님 말로 읽지 않는 표시(alter/aiTask/request.js)
      assistantMessage: result.text,
      skill: result.skill,
      draft: result.draft,
      confirmation: result.confirmation || null,
      assistantAttachments: (result.images || []).map((img) => ({ kind: "image", name: img.alt || "AI가 그린 그림", key: img.key, mimeType: img.mimeType || "image/png" })),
    });
    const answered = await recordAnswer(req.user.academyId, found.msg._id, read);
    // 받은 그림은 저장 키만 있으니 보기 주소를 붙여 돌려준다. 붙이지 않으면 대화를 다시 열 때까지 그림이 안 보였다(2026-12-20).
    const messages = withPreviewUrls(saved?.messages || [], req.user.academyId);
    return res.status(200).send({ conversationId: String(saved?.conversation?._id || ""), messages, answered });
  } catch (err) {
    const pub = toPublicAlterError(err);
    if (pub.status >= 500) logger.error(`alter ai task answer: ${err?.message}`);
    return res.status(pub.status).send({ code: pub.code, message: pub.message });
  }
};
