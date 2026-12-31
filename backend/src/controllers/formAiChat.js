/**
 * 양식 aiChat 항목 API
 */
import { logger } from "../log/logger.js";
import { School } from "../models/index.js";
import { loadLiveFormBoard } from "../services/liveFormBoard.js";
import { boardAccess } from "../services/boardAccess.js";
import { resolveBoardAiSeason } from "../services/boardAiSeason.js";
import { requestTimeZone } from "../services/academyTimeZone.js";
import {
  assertFormAiChatOpen,
  assertFormAiChatUploadAllowed,
  deleteFormAiChatSession,
  listFormAiChatMessages,
  listFormAiChatSessions,
  sendFormAiChatMessage,
} from "../services/formAiChat.js";
import { receiveAlterAttachment } from "../services/aiAlterPublic.js";
import { schoolPlace } from "../services/seasonAiAccess.js";
import { withExpiry } from "../services/aiChatRetention.js";
import { FIELD_REQUIRED } from "../messages/index.js";
import { fail } from "../messages/sentences.js";

/** 양식 판정에 넘길 「보드 보는 사람」: 학기 확인과 그 학기 역할(services/boardAccess.js). */
const boardViewerOf = (academyId, board, user) =>
  boardAccess(academyId, board, user);

const loadSchool = async (academyId, board) => {
  if (!board?.school) return null;
  return School(academyId).findById(board.school);
};

const sendServiceError = (res, err) => {
  if (err.status) {
    return res.status(err.status).send({ message: err.message });
  }
  logger.error(err.message);
  return fail(res, 500, "serverError");
};

/**
 * @memberof APIs.AltFormAPI
 * @function CFormAiChatAttachment
 * @route POST /alt-forms/:_id/ai-chat/attachment
 * @description 양식에 응답할 수 있는 학생·교사의 챗봇 첨부. Alter 교사 전용 업로드와 분리한다.
 */
export const uploadAttachment = async (req, res) => {
  try {
    const { form, board, error } = await loadLiveFormBoard(
      req.user.academyId,
      req.params._id
    );
    if (error) return res.status(error.status).send({ message: error.message });

    const viewer = await boardViewerOf(req.user.academyId, board, req.user);
    assertFormAiChatUploadAllowed({
      form,
      board,
      user: req.user,
      schoolRole: viewer,
      zone: await requestTimeZone(req),
    });

    const season = await resolveBoardAiSeason(
      req.user.academyId,
      board,
      req.user,
      req.query.season || req.body?.season
    );
    const school = await loadSchool(req.user.academyId, board);
    await assertFormAiChatOpen({
      academyId: req.user.academyId,
      form,
      user: req.user,
      season,
      school,
      viewer,
      checkQuota: true,
    });

    receiveAlterAttachment(req, res, season?._id || schoolPlace(school._id));
  } catch (err) {
    return sendServiceError(res, err);
  }
};

/**
 * @memberof APIs.AltFormAPI
 * @function CFormAiChatMessage
 * @route POST /alt-forms/:_id/ai-chat/messages
 */
export const sendMessage = async (req, res) => {
  try {
    const { form, board, error } = await loadLiveFormBoard(
      req.user.academyId,
      req.params._id
    );
    if (error) return res.status(error.status).send({ message: error.message });

    const { fieldId, rowId, content, skill, season: seasonId, attachments } =
      req.body || {};
    const incomingAttachments = Array.isArray(attachments) ? attachments : [];
    if (!fieldId) {
      return res.status(400).send({ message: FIELD_REQUIRED("fieldId") });
    }
    if (skill === "assessment-grade" && incomingAttachments.length > 0) {
      return fail(res, 400, "feedbackNoAttachment");
    }
    if (
      !String(content || "").trim() &&
      skill !== "assessment-grade" &&
      incomingAttachments.length === 0
    ) {
      return res.status(400).send({ message: FIELD_REQUIRED("content") });
    }

    const viewer = await boardViewerOf(req.user.academyId, board, req.user);
    const season = await resolveBoardAiSeason(
      req.user.academyId,
      board,
      req.user,
      seasonId
    );
    const school = await loadSchool(req.user.academyId, board);

    const result = await sendFormAiChatMessage({
      academyId: req.user.academyId,
      user: req.user,
      form,
      board,
      fieldId,
      rowId,
      content,
      attachments: incomingAttachments,
      skill,
      season,
      school,
      schoolRole: viewer,
    });

    return res.status(200).send({
      messages: result.messages,
      session: result.session,
      summary: result.summary,
      row: result.row,
    });
  } catch (err) {
    return sendServiceError(res, err);
  }
};

/**
 * @memberof APIs.AltFormAPI
 * @function RFormAiChatSessions
 * @route GET /alt-forms/:_id/ai-chat/sessions
 */
export const listSessions = async (req, res) => {
  try {
    const { form, board, error } = await loadLiveFormBoard(
      req.user.academyId,
      req.params._id
    );
    if (error) return res.status(error.status).send({ message: error.message });

    const viewer = await boardViewerOf(req.user.academyId, board, req.user);
    const sessions = await listFormAiChatSessions({
      academyId: req.user.academyId,
      form,
      board,
      user: req.user,
      schoolRole: viewer,
      fieldId: req.query.fieldId,
      rowId: req.query.row,
    });
    return res.status(200).send({ sessions: await withExpiry(req.user.academyId, board.school, "formChat", sessions) });
  } catch (err) {
    return sendServiceError(res, err);
  }
};

/**
 * @memberof APIs.AltFormAPI
 * @function RFormAiChatMessages
 * @route GET /alt-forms/:_id/ai-chat/sessions/:sessionId/messages
 */
export const listMessages = async (req, res) => {
  try {
    const { form, board, error } = await loadLiveFormBoard(
      req.user.academyId,
      req.params._id
    );
    if (error) return res.status(error.status).send({ message: error.message });

    const viewer = await boardViewerOf(req.user.academyId, board, req.user);
    const { session, messages } = await listFormAiChatMessages({
      academyId: req.user.academyId,
      form,
      board,
      user: req.user,
      schoolRole: viewer,
      sessionId: req.params.sessionId,
      limit: req.query.limit,
    });
    return res.status(200).send({ session, messages });
  } catch (err) {
    return sendServiceError(res, err);
  }
};

/**
 * @memberof APIs.AltFormAPI
 * @function DFormAiChatSession
 * @route DELETE /alt-forms/:_id/ai-chat/sessions/:sessionId
 */
export const removeSession = async (req, res) => {
  try {
    const { form, board, error } = await loadLiveFormBoard(
      req.user.academyId,
      req.params._id
    );
    if (error) return res.status(error.status).send({ message: error.message });

    const viewer = await boardViewerOf(req.user.academyId, board, req.user);
    await deleteFormAiChatSession({
      academyId: req.user.academyId,
      form,
      board,
      user: req.user,
      schoolRole: viewer,
      sessionId: req.params.sessionId,
    });
    return res.status(200).send();
  } catch (err) {
    return sendServiceError(res, err);
  }
};
