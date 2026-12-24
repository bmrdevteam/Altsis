/**
 * 양식 aiChat 항목: 권한·세션·프롬프트·전송
 */
import { loadAcademyForAi } from "./aiCredentials.js";
import {
  AIChatMessage,
  AIChatSession,
  AltSheetRow,
  Registration,
  School,
  Season,
} from "../models/index.js";
import { AI_ERRORS, FEATURE_PROFILES, truncateText } from "./aiPromptPolicy.js";
import { generateText, resolveModel, resolveProvider } from "./aiProvider.js";
import { SKILL_IDS, executeAssessmentGradeSkill } from "./aiSkills.js";
import { maskSensitiveText } from "./aiSafety.js";
import {
  attachmentsToSourceText,
  loadAlterImageParts,
  processAlterUpload,
} from "./aiAlterPublic.js";
import { logAIUsage } from "./aiUsage.js";
import { assertAiUserQuota } from "./aiUsageQuota.js";
import { ALTER_SAFETY_ETHICS } from "./aiAlterPublic.js";
import { assertCtrlEnabled } from "./entitlement.js";
import {
  canRespondForm,
  canViewAllRows,
  isFormMember,
} from "./altForms.js";
import { checkDraftSaveLimit } from "./sheetRowDraft.js";
import { isDraftSheetRow, splitSheetRows } from "../utils/sheetRowQuery.js";
import {
  FIELD_REQUIRED,
  PERMISSION_DENIED,
  __NOT_FOUND,
} from "../messages/index.js";
import { hasSchoolSkillConfig } from "./aiDrafts/kernel/promptPack.js";
import { sentence } from "../messages/sentences.js";
import { loadSchoolTimeZone } from "./academyTimeZone.js";

export { hasSchoolSkillConfig };

export const FORM_AI_CHAT_TYPE = "aiChat";
export const FORM_AI_CHAT_FEATURE = "form-ai-chat";

const PREVIEW_CHARS = 100;
const HISTORY_LIMIT = 16;
export const FORM_AI_CHAT_ATTACHMENT_LIMIT = 3;
const GUIDELINE_CHARS = 8000;
const LINK_LIST_LIMIT = 10;

export const isAiChatFieldType = (type) => String(type || "") === FORM_AI_CHAT_TYPE;

const findAiPermissionException = (exceptions, userId) => {
  const id = String(userId || "").trim();
  if (!id) return undefined;
  return (exceptions || []).find(
    (item) => String(item.user) === id || String(item.userId) === id
  );
};

export const hasSchoolAiPermissionAuthority = (school) => {
  const perm = school?.aiConfig?.permission;
  return (
    hasSchoolSkillConfig(school) ||
    perm?.teacher === true ||
    perm?.student === true ||
    (perm?.exceptions || []).length > 0
  );
};

export const resolveAiRolePermission = (school, season, role, userId) => {
  const useSchoolPerm = hasSchoolAiPermissionAuthority(school);
  const schoolPerm = school?.aiConfig?.permission;
  const seasonPerm = season?.aiSettings?.permission;
  if (role === "teacher") {
    const exception = findAiPermissionException(schoolPerm?.exceptions, userId);
    if (exception) return !!exception.isAllowed;
    return useSchoolPerm ? !!schoolPerm?.teacher : !!seasonPerm?.teacher;
  }
  return useSchoolPerm ? !!schoolPerm?.student : !!seasonPerm?.student;
};

export const newAiChatFieldIds = (previousFields = [], nextFields = []) => {
  const prev = new Set(
    (previousFields || [])
      .filter((f) => isAiChatFieldType(f?.type))
      .map((f) => String(f._id || ""))
  );
  return (nextFields || [])
    .filter((f) => isAiChatFieldType(f?.type) && !prev.has(String(f._id || "")))
    .map((f) => String(f._id));
};

export const isAiChatSendLocked = (row, allowResubmit) => {
  if (!row) return false;
  if (isDraftSheetRow(row)) return false;
  return !allowResubmit;
};

export const isAiChatRequiredMet = (studentMessageCount) =>
  Number(studentMessageCount || 0) >= 1;

export const buildAiChatRowSummary = (session) => ({
  sessionId: String(session._id),
  messageCount: Number(session.messageCount || 0),
  studentMessageCount: Number(session.studentMessageCount || 0),
  lastMessagePreview: session.lastMessagePreview || "",
  lastMessageAt: session.lastMessageAt
    ? new Date(session.lastMessageAt).toISOString()
    : undefined,
});

export const parseAiChatSummary = (value) => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const sessionId = String(value.sessionId || "").trim();
  if (!sessionId) return null;
  return {
    sessionId,
    messageCount: Number(value.messageCount || 0),
    studentMessageCount: Number(value.studentMessageCount || 0),
    lastMessagePreview: String(value.lastMessagePreview || ""),
    lastMessageAt: value.lastMessageAt || undefined,
  };
};

export const rowSummaryPointsToSession = (raw, sessionId) => {
  const summary = parseAiChatSummary(raw);
  return !!summary && summary.sessionId === String(sessionId || "");
};

/**
 * AI 챗봇 세션 메시지 열람 권한.
 * 교사(기록 전체)·본인 세션·결과 공유된 양식 멤버만 읽기 가능.
 */
export const canReadFormAiChatSession = ({
  canViewAll,
  isOwner,
  shareResponses,
  isMember,
}) => canViewAll || isOwner || (!!shareResponses && isMember);

const throwHttp = (status, message, code) => {
  const err = new Error(message);
  err.status = status;
  err.code = code || message;
  throw err;
};

/** 활동 챗봇 첨부는 양식에 응답할 수 있는 사용자만 올린다. Alter 교사 검사와 분리한다. */
export const assertFormAiChatUploadAllowed = ({
  form,
  board,
  user,
  schoolRole = null,
  now = new Date(),
  zone,
}) => {
  const respondCheck = canRespondForm(form, board, user, now, schoolRole, zone);
  if (!respondCheck.allowed) {
    throwHttp(403, respondCheck.message || PERMISSION_DENIED);
  }
};

const attachmentKeyPrefix = (academyId) => `${academyId}/alter/`;

/**
 * 클라이언트가 보낸 첨부 메타만 남긴다. 추출 텍스트는 받지 않는다.
 * 3개를 넘는 첨부는 앞의 3개만 사용한다.
 */
export const normalizeFormAiChatAttachments = (attachments, academyId) => {
  const prefix = attachmentKeyPrefix(academyId);
  const list = Array.isArray(attachments) ? attachments : [];
  return list.slice(0, FORM_AI_CHAT_ATTACHMENT_LIMIT).map((raw) => {
    const kind = raw?.kind === "image" || raw?.kind === "text" ? raw.kind : "";
    if (!kind) throwHttp(400, "지원하지 않는 첨부입니다.");
    const key = String(raw?.key || "");
    if (!key.startsWith(prefix) || key.includes("..") || key.length > 500) {
      throwHttp(400, "첨부 파일을 확인할 수 없습니다.");
    }
    const name =
      String(raw?.name || "첨부")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 200) || "첨부";
    return {
      kind,
      name,
      key,
      mimeType: String(raw?.mimeType || "").slice(0, 100),
    };
  });
};

const attachmentLabelContent = (attachments) =>
  (attachments || []).map((item) => `[첨부: ${item.name}]`).join(" ");

/** 대화는 본문 또는 첨부가 있어야 하고, 피드백 스킬은 첨부를 받지 않는다. */
export const resolveFormAiChatOutgoing = ({
  content,
  skill,
  attachments,
  academyId,
}) => {
  const incoming = Array.isArray(attachments) ? attachments : [];
  const isGradeSkill = String(skill || "") === SKILL_IDS.ASSESSMENT_GRADE;
  if (isGradeSkill && incoming.length > 0) {
    throwHttp(400, "피드백에는 파일을 첨부할 수 없습니다.");
  }
  const normalized = isGradeSkill
    ? []
    : normalizeFormAiChatAttachments(incoming, academyId);
  const raw = String(content || "").trim();
  if (!isGradeSkill && !raw && normalized.length === 0) {
    throwHttp(400, FIELD_REQUIRED("content"));
  }
  return { isGradeSkill, normalized, raw };
};

/** 문서 추출문과 이번 턴 이미지를 모델 content로 만든다. 이미지 part 형식은 buildMultimodalUserContent와 같다. */
export const composeFormAiChatTurnContent = (
  userText,
  preparedAttachments,
  imageParts
) => {
  const source = attachmentsToSourceText(preparedAttachments);
  const combined = [source, String(userText || "").trim()]
    .filter(Boolean)
    .join("\n\n");
  const text = maskSensitiveText(combined).text;
  const images = (imageParts || []).filter((img) => img?.data);
  if (!images.length) return text;
  const parts = [];
  if (text) parts.push({ type: "text", text });
  for (const img of images) {
    parts.push({
      type: "image",
      mimeType: String(img.mimeType || "image/jpeg"),
      data: img.data,
    });
  }
  return parts;
};

/** 이전 턴은 저장된 글만 두고, 마지막 사용자 메시지만 이번 턴 content로 바꾼다. */
export const buildFormAiChatModelMessages = (history, currentContent) => {
  const messages = (history || []).map((msg) => ({
    role: msg.senderType === "ai" ? "assistant" : "user",
    content: maskSensitiveText(msg.content || "").text,
  }));
  if (messages.length > 0 && currentContent != null) {
    messages[messages.length - 1] = {
      role: "user",
      content: currentContent,
    };
  }
  return messages;
};

export const withFormAiChatAttachmentPreviews = (messages, academyId, sign) => {
  const prefix = attachmentKeyPrefix(academyId);
  return (messages || []).map((msg) => {
    const raw = typeof msg?.toObject === "function" ? msg.toObject() : { ...msg };
    const attachments = (
      Array.isArray(raw.attachments) ? raw.attachments : []
    ).map((item) => {
      const next = {
        kind: item?.kind,
        name: item?.name || "첨부",
        key: item?.key || "",
        mimeType: item?.mimeType || "",
      };
      if (
        next.kind === "image" &&
        next.key.startsWith(prefix) &&
        typeof sign === "function"
      ) {
        try {
          return { ...next, previewUrl: sign(next.key, 3600) };
        } catch {
          // 서명에 실패해도 대화 조회는 유지하고, 화면은 파일 이름만 보여 준다.
          return next;
        }
      }
      return next;
    });
    return { ...raw, attachments };
  });
};

const attachFormAiChatPreviews = async (messages, academyId) => {
  const needsSign = (messages || []).some((msg) => {
    const raw = typeof msg?.toObject === "function" ? msg.toObject() : msg;
    return (raw?.attachments || []).some(
      (item) => item?.kind === "image" && item?.key
    );
  });
  let sign;
  if (needsSign) {
    const { signUrlForView } = await import("../_s3/fileBucket.js");
    sign = signUrlForView;
  }
  return withFormAiChatAttachmentPreviews(messages, academyId, sign);
};

const readFormAiChatAttachment = async (attachment) => {
  const { fileBucket, fileS3 } = await import("../_s3/fileBucket.js");
  let obj;
  try {
    obj = await fileS3
      .getObject({ Bucket: fileBucket, Key: attachment.key })
      .promise();
  } catch {
    throwHttp(400, `"${attachment.name}" 파일을 읽지 못했습니다.`);
  }
  const buf = Buffer.isBuffer(obj.Body) ? obj.Body : Buffer.from(obj.Body || "");
  return processAlterUpload({
    buffer: buf,
    mimeType: attachment.mimeType,
    originalName: attachment.name,
    fileKey: attachment.key,
    fileSize: buf.length,
  });
};

const loadFormAiChatPromptAttachments = async (attachments) => {
  const prepared = [];
  for (const attachment of attachments) {
    prepared.push(await readFormAiChatAttachment(attachment));
  }
  return prepared;
};

const storedAttachmentMeta = (prepared) =>
  (prepared || []).map((item) => ({
    kind: item.kind,
    name: String(item.name || "첨부").slice(0, 200),
    key: String(item.key || ""),
    mimeType: String(item.mimeType || ""),
  }));

export const assertFormAiInfrastructure = async ({
  academyId,
  user,
  season,
  school,
  checkQuota = true,
}) => {
  const academy = await loadAcademyForAi(academyId);
  if (!academy) throwHttp(404, __NOT_FOUND("academy"));
  if (!academy.aiEnabled) throwHttp(403, AI_ERRORS.NOT_ENABLED, AI_ERRORS.NOT_ENABLED);
  assertCtrlEnabled(academy);
  if (!academy.aiApiKey) {
    throwHttp(400, AI_ERRORS.API_KEY_NOT_SET, AI_ERRORS.API_KEY_NOT_SET);
  }
  if (!season?.aiSettings?.enabled) {
    throwHttp(403, AI_ERRORS.NOT_ENABLED_FOR_SEASON, AI_ERRORS.NOT_ENABLED_FOR_SEASON);
  }
  if (school && school.aiEnabled === false) {
    throwHttp(403, AI_ERRORS.NOT_ENABLED, AI_ERRORS.NOT_ENABLED);
  }
  if (checkQuota) {
    await assertAiUserQuota(academyId, user, academy);
  }
  return academy;
};

export const assertNewAiChatFieldsAllowed = async ({
  academyId,
  user,
  board,
  previousFields = [],
  nextFields = [],
  requestedSeasonId,
}) => {
  const added = newAiChatFieldIds(previousFields, nextFields);
  if (added.length === 0) return;
  const season = await resolveSeasonForFormAi(
    academyId,
    board,
    user,
    requestedSeasonId
  );
  if (!season) {
    throwHttp(403, AI_ERRORS.NOT_ENABLED_FOR_SEASON, AI_ERRORS.NOT_ENABLED_FOR_SEASON);
  }
  const school = board?.school
    ? await School(academyId).findById(board.school)
    : null;
  await assertTeacherCanAddAiChatField({
    academyId,
    user,
    season,
    school,
  });
};

export const assertTeacherCanAddAiChatField = async ({
  academyId,
  user,
  season,
  school,
}) => {
  const academy = await assertFormAiInfrastructure({
    academyId,
    user,
    season,
    school,
    checkQuota: false,
  });
  if (!resolveAiRolePermission(school, season, "teacher", user?._id)) {
    throwHttp(403, PERMISSION_DENIED);
  }
  return academy;
};

export const resolveSeasonForFormAi = async (
  academyId,
  board,
  user,
  requestedSeasonId
) => {
  if (requestedSeasonId) {
    const season = await Season(academyId).findById(requestedSeasonId);
    if (season) return season;
  }
  if (board?.season) {
    const season = await Season(academyId).findById(board.season);
    if (season) return season;
  }
  const schoolId = board?.school;
  const query = {
    user: user._id,
    isActivated: true,
  };
  if (schoolId) query.school = schoolId;
  const registration = await Registration(academyId)
    .findOne(query)
    .sort({ createdAt: -1 });
  if (!registration?.season) return null;
  return Season(academyId).findById(registration.season);
};

export const buildFormAiChatSystemPrompt = ({ form, field, board }) => {
  const formTitle = String(form?.title || "").trim() || "활동";
  const fieldLabel = String(field?.label || "").trim() || "AI 챗봇";
  const boardName = String(board?.name || board?.title || "").trim();
  const guidelines = truncateText(
    String(field?.content || "").trim(),
    GUIDELINE_CHARS
  );
  const links = (Array.isArray(field?.links) ? field.links : [])
    .slice(0, LINK_LIST_LIMIT)
    .map((l) => {
      const title = String(l?.title || l?.ogTitle || "").trim();
      const url = String(l?.url || "").trim();
      return url ? `- ${title || url}${title && url ? ` (${url})` : ""}` : "";
    })
    .filter(Boolean);
  const files = (Array.isArray(field?.attachments) ? field.attachments : [])
    .map((a) => String(a?.originalName || "").trim())
    .filter(Boolean)
    .map((name) => `- ${name}`);

  const materialLines = [...files, ...links];
  const materialsBlock =
    materialLines.length > 0
      ? `\n## 학습 자료\n${materialLines.join("\n")}`
      : "";
  const guidelineBlock = guidelines
    ? `\n## 교사 지침\n${guidelines}`
    : "";

  return `당신은 학교 활동 양식 안의 학습 도우미 "Alter"입니다.
이 대화는 교사와 양식 담당 교사가 열람할 수 있습니다.
활동: ${formTitle}${boardName ? ` (보드: ${boardName})` : ""}
항목: ${fieldLabel}

학생과 이 활동의 지침·자료 범위 안에서만 대화하세요.
강의계획서·평가·기록·문서 초안 등 다른 교사 업무 스킬로 화제를 돌리지 마세요.
답을 대신 제출하거나 다른 학생 정보를 추측하지 마세요.
한국어로 친절하고 이해하기 쉽게 답하세요.

${ALTER_SAFETY_ETHICS}${guidelineBlock}${materialsBlock}`.trim();
};

export const findAiChatField = (form, fieldId) =>
  (form?.fields || []).find(
    (f) => String(f._id) === String(fieldId) && isAiChatFieldType(f.type)
  ) || null;

const isRespondentGradeField = (field) =>
  !!field?.gradingMethod &&
  field.gradingMethod !== "none" &&
  field.permission !== "owner";

const firstGradeDraft = (draft) => {
  const first = Array.isArray(draft?.rows) ? draft.rows[0] : draft;
  return {
    first,
    byField: first?.byField || draft?.byField || {},
  };
};

const findRubricLevel = (form, rubricId, levelId) => {
  const rubric = (form?.rubrics || []).find(
    (r) => String(r.id) === String(rubricId)
  );
  const level = (rubric?.levels || []).find(
    (lv) => String(lv.id) === String(levelId)
  );
  return { rubric, level };
};

/** 채점 스킬 초안을 메시지 payload로 (owner 제외) */
export const buildAssessmentGradeChatPayload = (form, draft) => {
  const { first, byField } = firstGradeDraft(draft);
  const slim = {};
  for (const field of form?.fields || []) {
    if (!isRespondentGradeField(field)) continue;
    const grade = byField[String(field._id)];
    if (!grade) continue;
    const entry = {};
    const byRubric =
      grade.byRubric && typeof grade.byRubric === "object"
        ? grade.byRubric
        : {};
    const slimBy = {};
    for (const [rid, rg] of Object.entries(byRubric)) {
      const next = {};
      if (rg?.levelId) next.levelId = String(rg.levelId);
      const rubricComment = String(rg?.comment || "").trim();
      if (rubricComment) next.comment = rubricComment;
      if (next.levelId || next.comment) slimBy[rid] = next;
    }
    if (Object.keys(slimBy).length) entry.byRubric = slimBy;
    if (grade.score != null && Number.isFinite(Number(grade.score))) {
      entry.score = Number(grade.score);
    }
    if (grade.levelId) entry.levelId = String(grade.levelId);
    const comment = String(grade.comment || "").trim();
    if (comment) entry.comment = comment;
    slim[String(field._id)] = entry;
  }
  const finalComment = String(first?.final?.comment || "").trim();
  return {
    kind: "assessment-grade",
    byField: slim,
    ...(finalComment ? { final: { comment: finalComment } } : {}),
  };
};

/** 채점 스킬 초안을 양식 챗봇 메시지로 */
export const formatAssessmentGradeChatText = (form, draft) => {
  const { first, byField } = firstGradeDraft(draft);
  const lines = [];
  for (const field of form?.fields || []) {
    if (!isRespondentGradeField(field)) continue;
    const grade = byField[String(field._id)];
    if (!grade) continue;
    const heading = String(field.label || "").trim() || "항목";
    lines.push(`### ${heading}`);
    const byRubric =
      grade.byRubric && typeof grade.byRubric === "object"
        ? grade.byRubric
        : {};
    for (const [rid, entry] of Object.entries(byRubric)) {
      const { rubric, level } = findRubricLevel(form, rid, entry?.levelId);
      const title = String(rubric?.title || "").trim() || "루브릭";
      const label = String(level?.label || "").trim();
      if (label) {
        const points = Number(level?.points);
        const pointsText =
          level?.points != null && Number.isFinite(points)
            ? ` (${points}점)`
            : "";
        lines.push(`- ${title}: ${label}${pointsText}`);
      }
      if (String(entry?.comment || "").trim()) {
        lines.push(String(entry.comment).trim());
      }
    }
    if (grade.score != null && Number.isFinite(Number(grade.score))) {
      lines.push(`- 점수: ${grade.score}`);
    }
    if (String(grade.comment || "").trim()) {
      lines.push(String(grade.comment).trim());
    }
  }
  const finalComment = String(first?.final?.comment || "").trim();
  if (finalComment) {
    lines.push("### 총평");
    lines.push(finalComment);
  }
  return lines.join("\n").trim() || "채점 결과를 만들었습니다.";
};

const writeRowSummary = async (academyId, row, fieldId, session) => {
  if (!row?.data?.set) {
    const fresh = await AltSheetRow(academyId).findById(row._id);
    if (!fresh) return;
    fresh.data.set(fieldId, buildAiChatRowSummary(session));
    fresh.markModified("data");
    fresh._updatedAt = new Date();
    await fresh.save();
    return;
  }
  row.data.set(fieldId, buildAiChatRowSummary(session));
  row.markModified("data");
  row._updatedAt = new Date();
  await row.save();
};

export const ensureFormAiChatDraftRow = async ({
  academyId,
  form,
  user,
  rowId,
  zone,
}) => {
  if (rowId) {
    const existing = await AltSheetRow(academyId).findById(rowId);
    if (!existing || !existing.isActive) {
      throwHttp(404, __NOT_FOUND("row"));
    }
    if (String(existing.form) !== String(form._id)) {
      throwHttp(400, "양식이 일치하지 않습니다.");
    }
    const respondentId = existing._respondent?._id || existing._respondent;
    if (!respondentId || String(respondentId) !== String(user._id)) {
      throwHttp(403, PERMISSION_DENIED);
    }
    return existing;
  }

  const myRows = await AltSheetRow(academyId)
    .find({
      form: form._id,
      _respondent: user._id,
      isActive: true,
    })
    .lean();
  const { draftRows, submittedRows } = splitSheetRows(myRows);
  const limitCheck = checkDraftSaveLimit(form, submittedRows, draftRows, { zone });
  if (!limitCheck.allowed) {
    throwHttp(409, limitCheck.message);
  }
  if (limitCheck.existingDraft) {
    const existing = await AltSheetRow(academyId).findById(
      limitCheck.existingDraft._id
    );
    if (existing) return existing;
  }

  return AltSheetRow(academyId).create({
    sheet: form.sheet,
    form: form._id,
    board: form.board,
    _respondent: user._id,
    _respondentId: user.userId,
    _respondentName: user.userName,
    data: {},
    isDraft: true,
    _updatedAt: new Date(),
  });
};

export const getOrCreateFormAiChatSession = async ({
  academyId,
  board,
  form,
  fieldId,
  row,
  user,
}) => {
  let session = await AIChatSession(academyId).findOne({
    form: form._id,
    fieldId: String(fieldId),
    row: row._id,
  });
  if (session) return session;
  return AIChatSession(academyId).create({
    board: board._id,
    form: form._id,
    fieldId: String(fieldId),
    row: row._id,
    student: user._id,
    studentId: user.userId,
    studentName: user.userName,
  });
};

export const countStudentMessages = async (academyId, sessionId) =>
  AIChatMessage(academyId).countDocuments({
    session: sessionId,
    senderType: "student",
    isDeleted: false,
  });

export const findFormAiChatSessionForSubmit = async ({
  academyId,
  form,
  field,
  row,
  user,
}) => {
  const rowId = row?._id || row;
  if (rowId) {
    const byRow = await AIChatSession(academyId).findOne({
      form: form._id,
      fieldId: String(field._id),
      row: rowId,
    });
    if (byRow) return byRow;
  }
  if (user?._id && !rowId) {
    return AIChatSession(academyId)
      .findOne({
        form: form._id,
        fieldId: String(field._id),
        student: user._id,
      })
      .sort({ lastMessageAt: -1 });
  }
  return null;
};

export const assertAiChatRequiredOnSubmit = async ({
  academyId,
  form,
  row,
  field,
  visible,
  user,
}) => {
  if (!isAiChatFieldType(field?.type) || !field.required || !visible) {
    return null;
  }
  const session = await findFormAiChatSessionForSubmit({
    academyId,
    form,
    field,
    row,
    user,
  });
  if (!session) {
    return sentence("requiredFieldMissing", { label: field.label });
  }
  const studentCount = await countStudentMessages(academyId, session._id);
  if (!isAiChatRequiredMet(studentCount)) {
    return sentence("aiChatRequired", { label: field.label });
  }
  return null;
};

const callFormAi = async (academyId, academy, user, systemInstruction, messages) => {
  const provider = resolveProvider(academy.aiProvider);
  const modelName = resolveModel(provider, academy.aiModel);
  const profile = FEATURE_PROFILES.formAiChat || FEATURE_PROFILES.chat;

  try {
    const { text, tokenUsage } = await generateText({
      provider,
      apiKey: academy.aiApiKey,
      model: modelName,
      systemInstruction,
      messages,
      temperature: profile.temperature,
      maxTokens: profile.maxTokens,
    });
    const safeText = maskSensitiveText(text || "").text;
    logAIUsage(academyId, {
      user,
      provider,
      model: modelName,
      feature: profile.feature,
      success: !!safeText.trim(),
      errorCode: safeText.trim() ? undefined : AI_ERRORS.EMPTY_RESPONSE,
      tokenUsage,
    });
    if (!safeText.trim()) {
      throwHttp(500, AI_ERRORS.EMPTY_RESPONSE, AI_ERRORS.EMPTY_RESPONSE);
    }
    return { text: safeText, tokenUsage };
  } catch (err) {
    if (
      err.message !== AI_ERRORS.EMPTY_RESPONSE &&
      err.code !== AI_ERRORS.EMPTY_RESPONSE
    ) {
      logAIUsage(academyId, {
        user,
        provider,
        model: modelName,
        feature: profile.feature,
        success: false,
        errorCode:
          err.status === 404
            ? AI_ERRORS.MODEL_NOT_FOUND
            : err.status === 401 || err.status === 403
              ? AI_ERRORS.INVALID_API_KEY
              : err.code || AI_ERRORS.GENERATION_FAILED,
      });
    }
    throw err;
  }
};

export const sendFormAiChatMessage = async ({
  academyId,
  user,
  form,
  board,
  fieldId,
  rowId,
  content,
  attachments,
  skill,
  season,
  school,
  schoolRole,
}) => {
  const { isGradeSkill, normalized, raw } = resolveFormAiChatOutgoing({
    content,
    skill,
    attachments,
    academyId,
  });
  if (isGradeSkill && !form.settings?.assessmentMode) {
    throwHttp(400, "평가 모드 양식에서만 채점할 수 있습니다.");
  }

  const field = findAiChatField(form, fieldId);
  if (!field) throwHttp(404, __NOT_FOUND("field"));

  const zone = await loadSchoolTimeZone(academyId); // 응답 가능 판정과 초안 회차가 같은 시간대를 쓴다
  const respondCheck = canRespondForm(form, board, user, new Date(), schoolRole, zone);
  if (!respondCheck.allowed) {
    throwHttp(403, respondCheck.message || PERMISSION_DENIED);
  }

  const academy = await assertFormAiInfrastructure({
    academyId,
    user,
    season,
    school,
    checkQuota: true,
  });

  const row = await ensureFormAiChatDraftRow({
    academyId,
    form,
    user,
    rowId,
    zone,
  });

  if (isAiChatSendLocked(row, !!form.settings?.allowResubmit)) {
    throwHttp(403, "제출된 응답에서는 대화를 이어갈 수 없습니다.");
  }

  const session = await getOrCreateFormAiChatSession({
    academyId,
    board,
    form,
    fieldId: field._id,
    row,
    user,
  });

  const prepared = normalized.length
    ? await loadFormAiChatPromptAttachments(normalized)
    : [];
  const storedAttachments = storedAttachmentMeta(prepared);
  const imageParts = prepared.length ? await loadAlterImageParts(prepared) : [];
  const imageCount = prepared.filter((item) => item?.kind === "image" && item?.key)
    .length;
  if (imageCount && imageParts.length < imageCount) {
    throwHttp(400, "이미지를 읽지 못했습니다.");
  }
  const currentContent = composeFormAiChatTurnContent(raw, prepared, imageParts);
  if (
    prepared.length &&
    (currentContent === "" ||
      (Array.isArray(currentContent) && currentContent.length === 0))
  ) {
    throwHttp(400, "첨부 파일을 읽지 못했습니다.");
  }

  const safeUserText = maskSensitiveText(
    raw ||
      (storedAttachments.length
        ? attachmentLabelContent(storedAttachments)
        : "이 작성 중인 답을 루브릭에 맞게 피드백해 주세요.")
  ).text;
  const usedSkill = isGradeSkill ? SKILL_IDS.ASSESSMENT_GRADE : FORM_AI_CHAT_FEATURE;
  const userMsg = await AIChatMessage(academyId).create({
    session: session._id,
    board: board._id,
    senderType: "student",
    sender: user._id,
    senderId: user.userId,
    senderName: user.userName,
    content: safeUserText,
    skill: usedSkill,
    ...(storedAttachments.length ? { attachments: storedAttachments } : {}),
  });

  let text;
  let tokenUsage;
  let payload;
  if (isGradeSkill) {
    const graded = await executeAssessmentGradeSkill({
      academyId,
      user,
      academy,
      school,
      season,
      context: {
        formId: String(form._id),
        rowId: String(row._id),
        respondentPreview: true,
      },
      message: safeUserText,
    });
    text = formatAssessmentGradeChatText(form, graded.draft);
    payload = buildAssessmentGradeChatPayload(form, graded.draft);
    tokenUsage = graded.tokenUsage;
  } else {
    const recent = await AIChatMessage(academyId)
      .find({ session: session._id, isDeleted: false })
      .sort({ createdAt: -1 })
      .limit(HISTORY_LIMIT)
      .lean();
    recent.reverse();
    const chatMessages = buildFormAiChatModelMessages(recent, currentContent);
    const systemInstruction = buildFormAiChatSystemPrompt({ form, field, board });
    const generated = await callFormAi(
      academyId,
      academy,
      user,
      systemInstruction,
      chatMessages
    );
    text = generated.text;
    tokenUsage = generated.tokenUsage;
  }

  const aiMsg = await AIChatMessage(academyId).create({
    session: session._id,
    board: board._id,
    senderType: "ai",
    sender: null,
    senderId: null,
    senderName: "Alter",
    content: text,
    skill: usedSkill,
    ...(payload ? { payload } : {}),
    tokenUsage,
  });

  session.lastMessageAt = new Date();
  session.lastMessagePreview = text.substring(0, PREVIEW_CHARS);
  session.messageCount = (session.messageCount || 0) + 2;
  session.studentMessageCount = (session.studentMessageCount || 0) + 1;
  await session.save();
  await writeRowSummary(academyId, row, String(field._id), session);

  return {
    row,
    session,
    messages: await attachFormAiChatPreviews([userMsg, aiMsg], academyId),
    summary: buildAiChatRowSummary(session),
  };
};

export const annotateSessionsWithRowStatus = (sessions, activeRowIds) => {
  const ids =
    activeRowIds instanceof Set
      ? activeRowIds
      : new Set([...(activeRowIds || [])].map((id) => String(id)));
  return (sessions || []).map((session) => {
    const rowId = session?.row ? String(session.row) : "";
    return {
      ...session,
      responseDeleted: !rowId || !ids.has(rowId),
    };
  });
};

export const listFormAiChatSessions = async ({
  academyId,
  form,
  board,
  user,
  schoolRole,
  fieldId,
  rowId,
}) => {
  const canViewAll = canViewAllRows(form, board, user, schoolRole);
  if (!canViewAll && !isFormMember(form, board, user, schoolRole)) {
    throwHttp(403, PERMISSION_DENIED);
  }

  const query = { form: form._id };
  if (fieldId) query.fieldId = String(fieldId);
  if (rowId) query.row = rowId;
  if (!canViewAll) query.student = user._id;

  const sessions = await AIChatSession(academyId)
    .find(query)
    .sort({ lastMessageAt: -1 })
    .lean();
  const rowIds = [
    ...new Set(
      sessions.map((session) => session.row).filter(Boolean).map(String)
    ),
  ];
  const activeRows =
    rowIds.length > 0
      ? await AltSheetRow(academyId)
          .find({ _id: { $in: rowIds }, isActive: true })
          .select("_id")
          .lean()
      : [];
  return annotateSessionsWithRowStatus(
    sessions,
    new Set(activeRows.map((row) => String(row._id)))
  );
};

export const listFormAiChatMessages = async ({
  academyId,
  form,
  board,
  user,
  schoolRole,
  sessionId,
  limit = 200,
}) => {
  const canViewAll = canViewAllRows(form, board, user, schoolRole);
  const isMember = isFormMember(form, board, user, schoolRole);
  if (!canViewAll && !isMember) {
    throwHttp(403, PERMISSION_DENIED);
  }

  const session = await AIChatSession(academyId).findById(sessionId);
  if (!session || String(session.form) !== String(form._id)) {
    throwHttp(404, __NOT_FOUND("session"));
  }
  const isOwner = String(session.student) === String(user._id);
  if (
    !canReadFormAiChatSession({
      canViewAll,
      isOwner,
      shareResponses: form.settings?.shareResponses,
      isMember,
    })
  ) {
    throwHttp(403, PERMISSION_DENIED);
  }

  const cap = Math.min(500, Math.max(1, Number(limit) || 200));
  const messages = await AIChatMessage(academyId)
    .find({ session: sessionId, isDeleted: false })
    .sort({ createdAt: 1 })
    .limit(cap)
    .lean();
  return {
    session,
    messages: await attachFormAiChatPreviews(messages, academyId),
  };
};

export const deleteFormAiChatSession = async ({
  academyId,
  form,
  board,
  user,
  schoolRole,
  sessionId,
}) => {
  if (!canViewAllRows(form, board, user, schoolRole)) {
    throwHttp(403, PERMISSION_DENIED);
  }
  const session = await AIChatSession(academyId).findById(sessionId);
  if (!session || String(session.form) !== String(form._id)) {
    throwHttp(404, __NOT_FOUND("session"));
  }

  const fieldId = session.fieldId ? String(session.fieldId) : "";
  const rowId = session.row;
  await AIChatMessage(academyId).deleteMany({ session: session._id });
  await session.deleteOne();

  if (!rowId || !fieldId) return;
  const row = await AltSheetRow(academyId).findById(rowId);
  if (!row?.isActive) return;
  const current = row.data?.get ? row.data.get(fieldId) : row.data?.[fieldId];
  if (!rowSummaryPointsToSession(current, sessionId)) return;
  if (row.data?.delete) row.data.delete(fieldId);
  else if (row.data) delete row.data[fieldId];
  row.markModified("data");
  row._updatedAt = new Date();
  await row.save();
};
