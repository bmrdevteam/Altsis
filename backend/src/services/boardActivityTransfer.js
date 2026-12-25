/**
 * 보드 활동을 옮겨 만드는 한 길(#2778). 복제·올리기·템플릿 적용이 모두 여기로 온다.
 * 항목을 옮겨 적는 일은 변환기(services/templateConverter)가 하고, 이 파일은 받은 값을 검사해 활동과 빈 기록 시트를 만든다.
 */
import { AltForm, AltSheet } from "../models/index.js";
import { applyWeekdayScheduleNormalize, syncWeekdayRequiredCount, validateExclusiveFormModes, EXCLUSIVE_FORM_MODES_CODE, normalizeFormAccess } from "./altForms.js";
import { assertNewAiChatFieldsAllowed } from "./formAiChat.js";
import { defaultNameFor } from "./creatorLocale.js";
import { importFromTransfer } from "./templateConverter/index.js";
import { BOARD_ACTIVITY } from "../constants/templates.js";
import { emitDomainEvent } from "../events/domainEvents.js";
import { FIELD_INVALID } from "../messages/index.js";
import { bodyOf } from "../messages/sentences.js";

/** 컨트롤러가 그대로 응답으로 보낼 거절. */
const refusal = (status, body) => Object.assign(new Error(body.message), { status, body });

/** 변환기가 거절한 까닭 → 응답. */
const CONVERTER_REFUSALS = {
  INVALID_FILE: "formData",
  INVALID_ATTACHMENT_KEY: "attachments",
  UNSUPPORTED_KIND: "kind",
  INVALID_RECORD_FORM: "formArchive",
  INVALID_EVALUATION_ITEM: "formEvaluation",
  INVALID_PACK: "pack",
  INVALID_TITLE: "title",
  INVALID_BOARD: "board",
  INVALID_POST: "post",
};
export const refusalOfConverterError = (err) => {
  const field = err?.isConverterError ? CONVERTER_REFUSALS[err.code] : null;
  return field ? refusal(400, { message: FIELD_INVALID(field) }) : null;
};

/**
 * 변환기가 준 값으로 활동과 빈 기록 시트를 만든다.
 * @param {string} academyId
 * @param {object} board Board 문서
 * @param {object} user req.user
 * @param {object} values importBoardActivity의 결과(제목은 부른 쪽이 정해 넣는다)
 * @returns {Promise<{ form: object, sheet: object }>}
 */
export const createBoardActivity = async (academyId, board, user, values) => {
  const form = await AltForm(academyId).create({
    board: board._id,
    school: board.school,
    creator: user._id,
    creatorId: user.userId,
    creatorName: user.userName,
    title: values.title,
    description: values.description,
    kind: values.kind,
    fields: values.fields,
    rubrics: values.rubrics,
    approvalGroups: values.approvalGroups,
    isDraft: values.isDraft === true,
    members: normalizeFormAccess(values.members),
    writers: normalizeFormAccess(values.writers),
    settings: values.settings,
  });
  const sheet = await AltSheet(academyId).create({ form: form._id, board: form.board, school: form.school, name: form.title });
  form.sheet = sheet._id;
  await form.save();
  return { form, sheet };
};

/**
 * 옮길 모양(내려받기 파일 또는 템플릿 본문)으로 새 활동을 만든다.
 * 권한(보드에 활동을 만들 수 있는지)은 부른 쪽이 먼저 본다.
 *
 * @param {object} input
 * @param {string} input.academyId
 * @param {object} input.board
 * @param {object} input.user
 * @param {object} input.portable 옮길 모양
 * @param {string} input.zone 학교 시간대(요일마다 설정의 회차 수를 센다)
 * @param {string} [input.seasonId] AI 대화 칸을 쓸 수 있는지 볼 학기
 * @param {string} [input.title] 이름을 따로 줄 때
 * @param {boolean} [input.forceDraft] 비공개로 만든다(템플릿 적용)
 * @param {{ openAt?: unknown, closeAt?: unknown }} [input.period] 템플릿 적용일 때: 받는 쪽이 넣는 열림·마감(템플릿에는 날짜가 없다).
 *   둘 다 있어야 요일마다 설정이 켜진다. 없으면 요일마다 설정 없이 만든다
 * @returns {Promise<{ form: object, sheet: object }>}
 * @throws 거절(err.status, err.body)
 */
export const receiveBoardActivity = async ({ academyId, board, user, portable, zone, seasonId, title, forceDraft = false, period }) => {
  let values;
  try {
    values = importFromTransfer(BOARD_ACTIVITY, portable, { academyId });
  } catch (err) {
    throw refusalOfConverterError(err) || err;
  }
  const settings = Object.keys(values.settings).length > 0 ? values.settings : { allowResubmit: false };
  for (const key of ["openAt", "closeAt"]) {
    if (period?.[key]) settings[key] = period[key];
  }
  // 템플릿에는 날짜가 없다. 받는 쪽이 기간을 넣지 않았으면 요일마다 설정은 끈 채로 만든다(기간 없이는 켤 수 없다).
  if (period && settings.weekdaySchedule?.enabled && !(settings.openAt && settings.closeAt)) delete settings.weekdaySchedule;
  const schedule = applyWeekdayScheduleNormalize(settings);
  if (schedule.error) throw refusal(400, { message: schedule.error, code: schedule.code });
  syncWeekdayRequiredCount(settings, zone);
  const modeError = validateExclusiveFormModes(settings);
  if (modeError) throw refusal(400, { message: modeError, code: EXCLUSIVE_FORM_MODES_CODE });

  try {
    await assertNewAiChatFieldsAllowed({ academyId, user, board, previousFields: [], nextFields: values.fields, requestedSeasonId: seasonId });
  } catch (err) {
    if (err.status) throw refusal(err.status, bodyOf(err));
    throw err;
  }

  const asked = typeof title === "string" ? title.trim() : "";
  const { form, sheet } = await createBoardActivity(academyId, board, user, {
    ...values,
    settings,
    title: (asked && asked.length <= 120 ? asked : "") || values.title || (await defaultNameFor(user, "importedForm")),
    isDraft: forceDraft || values.isDraft,
  });

  if (!form.isDraft) {
    emitDomainEvent("form_posted", {
      academyId,
      entityType: "altForm",
      entityId: String(form._id),
      actorUserId: String(user._id),
      formName: form.title,
      boardName: board.name,
      kind: "post",
      boardId: String(form.board || ""),
      formId: String(form._id),
    });
  }
  return { form, sheet };
};
