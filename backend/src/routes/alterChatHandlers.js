/**
 * Alter chat HTTP handlers. Routes compose these so the AI controller
 * does not import alter conversation, attachment, or search services.
 */
import { logger } from "../log/logger.js";
import { toPublicAlterError } from "../alter/core/errors.js";
import { redeemDispatch } from "../alter/skills/dispatch.js";
import { confirmationReply } from "../alter/skills/confirmationReply.js";
import { closeConversationTasks } from "../alter/skills/taskStore.js";
import { viewAlterAudits } from "../services/alterAudit.js";
import { SKILL_IDS, assertSeasonAiAccess, resolveSkillPrepSettings, resolveSkillId } from "../services/aiSkills.js";
import { entryOf } from "../services/aiEntry.js";
import { requestTimeZone } from "../services/academyTimeZone.js";
import { isStaffAuth } from "../services/aiLibraryAcl.js";
import { withExpiry } from "../services/aiChatRetention.js";
import {
  listAlterConversations as listAlterConversationsSvc,
  createAlterConversation as createAlterConversationSvc,
  listAlterMessages as listAlterMessagesSvc,
  renameAlterConversation as renameAlterConversationSvc,
  deleteAlterConversation as deleteAlterConversationSvc,
  bulkDeleteAlterConversations as bulkDeleteAlterConversationsSvc,
  getActiveAlterConversation as getActiveAlterConversationSvc,
  setActiveAlterConversation as setActiveAlterConversationSvc,
  syncAlterConfirmationMessage,
} from "../services/alterConversations.js";
import { receiveAlterAttachment } from "../services/alterAttachmentUpload.js";
import { copyAlterAttachmentToFormLive } from "../services/alterAttachmentToForm.js";
import { STORAGE_LIMIT } from "../messages/index.js";
import { buildSearchScopeOptions } from "../services/alterSearchCatalog.js";

const sendAlterError = (res, err) => {
  const pub = toPublicAlterError(err);
  logger.error(err?.message || pub.message);
  return res.status(pub.status).send({ code: pub.code, message: pub.message });
};

/**
 * @memberof APIs.AIAPI
 * @function UploadAlterAttachment API
 * @route POST /ai/alter/attachment
 * @description Alter 첨부 업로드. 문서는 텍스트 추출, 이미지는 S3 key 반환.
 */
export const uploadAlterAttachment = async (req, res) => {
  try {
    const seasonId = req.query.season || req.body?.season;
    if (!seasonId) {
      return res.status(400).send({ code: "INVALID_INPUT", message: "학기가 필요합니다." });
    }

    // 학생 모드의 에이전트 대화도 첨부를 쓴다. 쓰는 곳은 같은 입구 검사를 다시 거친다.
    await assertSeasonAiAccess(req.user.academyId, req.user, seasonId, { allowStudent: true, allowSchool: "member" });
    receiveAlterAttachment(req, res, seasonId);
  } catch (err) {
    return sendAlterError(res, err);
  }
};

/**
 * Alter 대화 첨부를 양식 응답 파일 칸에 넣을 복사본으로 만든다.
 * @route POST /ai/alter/attachment/form-file  body: { season, key, name? }
 * 돌려주는 모양은 양식 첨부 올리기(files/form)와 같다: { originalName, key, mimeType, size }.
 */
export const copyAlterAttachmentToFormFile = async (req, res) => {
  try {
    const seasonId = req.body?.season;
    if (!seasonId || !req.body?.key) {
      return res.status(400).send({ code: "INVALID_INPUT", message: "학기와 첨부가 필요합니다." });
    }
    await assertSeasonAiAccess(req.user.academyId, req.user, seasonId, { allowStudent: true, allowSchool: "member" });
    const file = await copyAlterAttachmentToFormLive({
      academyId: req.user.academyId,
      userId: req.user._id,
      seasonId: String(seasonId),
      key: String(req.body.key),
      name: req.body.name,
    });
    return res.status(200).send(file);
  } catch (err) {
    if (err?.code === STORAGE_LIMIT) {
      return res.status(403).send({ code: "LIMIT_REACHED", message: "학원 저장 공간이 가득 차 첨부를 양식에 넣지 못했습니다." });
    }
    return sendAlterError(res, err);
  }
};

/**
 * Alter prep — 스킬별 저장된 지침·참고자료
 * @route GET /ai/alter/skill-settings?season=&skill=
 */
export const getAlterSkillSettings = async (req, res) => {
  try {
    const seasonId = req.query.season;
    const skill = resolveSkillId(req.query.skill || SKILL_IDS.CHAT);
    const { season, school, registration } = await assertSeasonAiAccess(
      req.user.academyId,
      req.user,
      seasonId,
      { ...entryOf({ skill }), allowStudent: false }
    );
    const settings = await resolveSkillPrepSettings(
      req.user.academyId,
      school,
      season,
      skill,
      {
        userId: req.user._id,
        isTeacher:
          isStaffAuth(req.user.auth, req.user, school?._id) ||
          registration?.role === "teacher",
      }
    );
    if (skill === SKILL_IDS.SEARCH) {
      settings.searchScope = await buildSearchScopeOptions({
        academyId: req.user.academyId,
        school,
      });
    }
    return res.status(200).send(settings);
  } catch (err) {
    return sendAlterError(res, err);
  }
};

/**
 * Alter 대화 목록
 * @route GET /ai/alter/conversations?school=&season=&before=&beforeId=&q=
 * school 우선. season만 있으면 해당 학기의 학교로 조회 (하위 호환).
 * 학기와 무관하게 학교 단위로 대화를 모은다.
 */
export const listAlterConversations = async (req, res) => {
  try {
    const { conversations, hasMore } = await listAlterConversationsSvc({
      academyId: req.user.academyId,
      userId: req.user._id,
      schoolId: req.query.school,
      seasonId: req.query.season,
      limit: req.query.limit,
      before: req.query.before,
      beforeId: req.query.beforeId,
      q: req.query.q,
    });
    return res.status(200).send({ conversations: await withExpiry(req.user.academyId, conversations[0]?.school, "alter", conversations), hasMore });
  } catch (err) {
    return sendAlterError(res, err);
  }
};

/**
 * 새로고침 뒤에 다시 열 대화
 * @route GET /ai/alter/conversations/active?school=
 */
export const getActiveAlterConversation = async (req, res) => {
  try {
    const conversation = await getActiveAlterConversationSvc({
      academyId: req.user.academyId,
      userId: req.user._id,
      schoolId: req.query.school,
    });
    return res.status(200).send({ conversation: conversation || null });
  } catch (err) {
    return sendAlterError(res, err);
  }
};

/**
 * @route PUT /ai/alter/conversations/active
 * conversationId 가 없으면 활성 대화를 지운다.
 */
export const setActiveAlterConversation = async (req, res) => {
  try {
    const { conversationId, school: schoolId } = req.body || {};
    const result = await setActiveAlterConversationSvc({
      academyId: req.user.academyId,
      userId: req.user._id,
      schoolId,
      conversationId: conversationId || null,
    });
    return res.status(200).send(result);
  } catch (err) {
    return sendAlterError(res, err);
  }
};

/**
 * Alter 대화 생성
 * @route POST /ai/alter/conversations
 */
export const createAlterConversation = async (req, res) => {
  try {
    const {
      season: seasonId,
      title,
      pageType,
      contextLabel,
      syllabusId,
    } = req.body || {};
    const conversation = await createAlterConversationSvc({
      academyId: req.user.academyId,
      userId: req.user._id,
      seasonId,
      title,
      pageType,
      contextLabel,
      syllabusId,
    });
    return res.status(200).send({ conversation });
  } catch (err) {
    return sendAlterError(res, err);
  }
};

/**
 * Alter 메시지 목록
 * @route GET /ai/alter/conversations/:id/messages
 */
export const listAlterMessages = async (req, res) => {
  try {
    const { messages, status, conversation } = await listAlterMessagesSvc({
      academyId: req.user.academyId,
      userId: req.user._id,
      conversationId: req.params.id,
      limit: req.query.limit,
    });
    return res.status(200).send({ messages, status, conversation });
  } catch (err) {
    return sendAlterError(res, err);
  }
};

/**
 * Alter 대화 이름 변경
 * @route PATCH /ai/alter/conversations/:id
 */
export const renameAlterConversation = async (req, res) => {
  try {
    const conversation = await renameAlterConversationSvc({
      academyId: req.user.academyId,
      userId: req.user._id,
      conversationId: req.params.id,
      title: req.body?.title,
    });
    return res.status(200).send({ conversation });
  } catch (err) {
    return sendAlterError(res, err);
  }
};

/**
 * Alter 대화 삭제(소프트)
 * @route DELETE /ai/alter/conversations/:id
 */
export const deleteAlterConversation = async (req, res) => {
  try {
    const { academyId, _id: userId } = req.user;
    await deleteAlterConversationSvc({ academyId, userId, conversationId: req.params.id });
    await closeConversationTasks(academyId, userId, [req.params.id]); // 지운 대화의 진행 중 작업도 닫는다(#1306).
    return res.status(200).send({ ok: true });
  } catch (err) {
    return sendAlterError(res, err);
  }
};

/**
 * Alter 대화 일괄 삭제(소프트)
 * @route POST /ai/alter/conversations/bulk-delete
 */
const CONFIRM_STATUS = {
  NOT_FOUND: 404,
  FORBIDDEN: 403,
  CONSUMED: 409,
  EXPIRED: 410,
  STAGE: 409,
  NO_EXECUTOR: 501,
};

/**
 * Spend a one-time skill confirmation.
 * proceed runs the draft. apply records consent and does not save the form.
 * @route POST /ai/alter/confirmations/:id
 */
export const postAlterConfirmation = async (req, res) => {
  try {
    const action = String(req.body?.action || "");
    const outcome = await redeemDispatch({
      academyId: req.user.academyId,
      actorId: req.user._id,
      user: req.user,
      confirmationId: req.params.id, timeZone: await requestTimeZone(req),
      action, choice: typeof req.body?.choice === "string" ? req.body.choice.slice(0, 40) : undefined, // 카드에서 고른 보기(alter/core/cardChoice.js)
      edits: req.body?.edits, // 카드에서 고친 칸(alter/core/cardEdits.js가 모양과 값을 본다)
    });
    if (!outcome.ok) {
      if (outcome.spent) {
        // 저장은 실패했지만 카드는 이미 썼다. 다시 열어도 누를 수 있는 카드로 보이지 않게 한다.
        await syncAlterConfirmationMessage({
          academyId: req.user.academyId,
          userId: req.user._id,
          confirmationId: req.params.id,
          status: "consumed",
          content: outcome.message, contentI18n: [{ key: "say.result.failed", params: {}, more: true }], // 종류: 다른 언어 화면용
        }).catch((err) => logger.error(`alter confirmation persist: ${err.message}`));
      }
      return res.status(CONFIRM_STATUS[outcome.code] || 400).send({
        code: outcome.code,
        message: outcome.message,
      });
    }
    try {
      const imageAttachments = (outcome.images || [])
        .filter((image) => image?.key)
        .map((image) => ({
          kind: "image",
          name: image.name || image.alt || "생성된 이미지",
          key: image.key,
          mimeType: image.mimeType || "image/png",
        }));
      if (action === "cancel") {
        await syncAlterConfirmationMessage({
          academyId: req.user.academyId,
          userId: req.user._id,
          confirmationId: req.params.id,
          status: "cancelled",
        });
      } else if (action === "apply") {
        await syncAlterConfirmationMessage({
          academyId: req.user.academyId,
          userId: req.user._id,
          confirmationId: req.params.id,
          status: "consumed",
        });
      } else if (action === "recheck") {
        // 다시 확인은 저장하지 않는다. 카드에 남은 확인 결과만 바꾼다(#879).
        await syncAlterConfirmationMessage({
          academyId: req.user.academyId,
          userId: req.user._id,
          confirmationId: req.params.id,
          status: "consumed",
          saveCheck: outcome.check,
        });
      } else if (action === "proceed") {
        await syncAlterConfirmationMessage({
          academyId: req.user.academyId,
          userId: req.user._id,
          confirmationId: req.params.id,
          content: outcome.text || "", contentI18n: outcome.said, // said: 결과 글의 종류와 값(다른 언어 화면용)
          // 카드가 초안을 새로 내지 않았으면(일정 저장 등) 같은 답에 있던 초안(문서 등)은 그대로 둔다.
          // null로 덮어 다시 열면 같은 턴에 만든 문서 카드가 사라졌다(#750). 화면도 data.draft || msg.draft로 둔다.
          ...(outcome.draft ? { draft: outcome.draft } : {}),
          ...(outcome.review ? { review: outcome.review } : {}),
          ...(outcome.confirmation
            ? { confirmation: outcome.confirmation }
            : { status: "consumed", ...(outcome.check ? { saveCheck: outcome.check } : {}), ...(outcome.refresh ? { refresh: outcome.refresh } : {}) }),
          attachments: imageAttachments,
          ...(outcome.links?.length ? { links: outcome.links } : {}),
        });
      }
    } catch (persistErr) {
      logger.error(`alter confirmation persist: ${persistErr.message}`);
    }
    return res.status(200).send(confirmationReply(outcome));
  } catch (err) {
    return sendAlterError(res, err);
  }
};

/**
 * Audit log view. Owner sees every academy (and turn traces with ?traces=1). Admin sees one academy summary.
 * @route GET /ai/alter/audits
 */
export const getAlterAudits = async (req, res) => {
  try {
    const result = await viewAlterAudits({
      user: req.user,
      academyId: req.user.academyId,
      queryAcademyId: req.query?.academyId,
      from: req.query?.from,
      to: req.query?.to,
      traces: req.query?.traces === "1",
    });
    return res.status(200).send(result);
  } catch (err) {
    return sendAlterError(res, err);
  }
};

export const bulkDeleteAlterConversations = async (req, res) => {
  try {
    const { academyId, _id: userId } = req.user;
    const result = await bulkDeleteAlterConversationsSvc({ academyId, userId, conversationIds: req.body?.ids });
    await closeConversationTasks(academyId, userId, result?.deleted || []);
    return res.status(200).send(result);
  } catch (err) {
    return sendAlterError(res, err);
  }
};
