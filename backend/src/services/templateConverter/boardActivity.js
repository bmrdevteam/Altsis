/**
 * 보드 활동 변환기(#2778). 복제·내려받기·올리기·템플릿이 활동의 항목을 옮겨 적는 한 곳이다.
 *
 *   저장된 활동 ──exportBoardActivity(쓰임)──▶ 옮길 모양 ──importBoardActivity──▶ 새 활동에 넣을 값
 *
 * 옮기는 키는 아래 FIELD_KEYS·SETTING_KEYS 두 목록뿐이고, 쓰임마다 무엇을 빼는지는 CARRIES 표가 정한다.
 * 모델(models/AltForm.js)에 칸 키를 더하면 FIELD_KEYS에도 더한다(어긋나면 tests/services/templateStoreDb.test.js가 떨어진다).
 * DB를 읽거나 쓰지 않는다.
 */
import crypto from "crypto";
import { aiUseOf } from "../../utils/formAiUse.js";
import { isFormFileKey } from "../../_s3/formMulter.js";
import { sanitizeApprovalGroups } from "../../utils/approvalLine.js";
import { FORM_MEMBER_GROUPS } from "../../utils/formAccess.js";
import { depositOf, movePrices, withoutAccount } from "../depositAccount.js";
import { optionIdsOf } from "../optionIds.js";
import { withoutFileUrls } from "./fileUrls.js";
import { outputOf, remapOutput } from "../../utils/activityOutput.js";
import { remapCalc } from "../../utils/activityCalc.js";

/** 칸에서 옮기는 키. 칸 id(`_id`)는 따로 다룬다(받을 때마다 새로 붙인다). */
export const FIELD_KEYS = Object.freeze([
  "label",
  "type",
  "permission",
  "visibleToRespondent",
  "required",
  "options",
  "validation",
  "content",
  "order",
  "displayCondition",
  "correctAnswer",
  "points",
  "gradingMethod",
  "rubricId",
  "rubricIds",
  "duplicateCheck",
  "approvalLine",
  "circulation",
  "attachments",
  "links",
  "deposit",
]);

/** 일부러 옮기지 않는 키. 보기 번호는 그 활동 안에서만 뜻이 있어 새 활동이 새로 매긴다(services/optionIds.js). */
export const FIELD_KEYS_LEFT = Object.freeze(["optionIds"]);

/** 설정에서 옮기는 키. */
export const SETTING_KEYS = Object.freeze([
  "allowResubmit",
  "allowMultipleResponses",
  "requiredResponseCount",
  "requiredMode",
  "quizMode",
  "quizSettings",
  "assessmentMode",
  "assessmentSettings",
  "directInputMode",
  "shareResponses",
  "showOwnerFields",
  "showOwnResponse",
  "aiUse",
  "approverRange",
  "next",
  "openAt",
  "closeAt",
  "weekdaySchedule",
]);

/** 그 학교의 그 학기에 묶인 날짜: 열림·마감(설정)과 날짜 칸의 범위(검사 규칙). */
const DATE_SETTING_KEYS = ["openAt", "closeAt"];
const DATE_RANGE_KEYS = ["minDate", "maxDate"];

/**
 * 쓰임마다 싣는 것.
 *  - clone(복제): 같은 학원 안이라 전부 싣는다.
 *  - file(내려받기): 사람 정보와 받는 계좌를 뺀다. 첨부와 날짜는 같은 학원에 다시 올릴 수 있게 둔다.
 *  - template(템플릿): 사람 정보, 받는 계좌, 첨부 파일과 안내 글 속 그림의 파일 주소, 날짜, 비공개와 작성 권한을 뺀다.
 *    멤버는 역할 묶음만 남긴다: 교직원만 보는 활동이 템플릿을 거쳐 학생에게 열리지 않게.
 * 응답(기록 행)은 어느 쓰임에도 싣지 않는다.
 */
const CARRIES = Object.freeze({
  clone: { people: true, attachments: true, dates: true, access: true },
  file: { people: false, attachments: true, dates: true, access: true },
  template: { people: false, attachments: false, dates: false, access: false },
});

export const BOARD_ACTIVITY_PURPOSES = Object.freeze(Object.keys(CARRIES));

/** 변환기가 거절하는 까닭. 컨트롤러가 code를 보고 응답을 고른다. */
export const converterError = (code) => Object.assign(new Error(code), { code, isConverterError: true });

const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
/** Mongoose 문서·lean 객체를 평범한 값으로(날짜는 ISO 글자, 번호는 글자). */
const plainOf = (value) => JSON.parse(JSON.stringify(value ?? null));
/** 목록 안 문서마다 Mongoose가 붙인 `_id`를 뺀다(원본 DB의 번호라 옮길 까닭이 없다). */
const withoutInnerIds = (value) => {
  if (Array.isArray(value)) return value.map(withoutInnerIds);
  if (!isRecord(value)) return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => key !== "_id")
      .map(([key, inner]) => [key, withoutInnerIds(inner)])
  );
};

const isHttpUrl = (url) => {
  try {
    const parsed = new URL(String(url || ""));
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
};

/**
 * 칸의 사람 정보를 뺀다. 결재 단계의 이름·순서·방식과 회람의 방식은 남긴다.
 * 「지정」(fixed)이던 사람을 뺐으면 받는 쪽에서 다시 지정해야 제출할 수 있으므로 알린다.
 * @returns {boolean} 지정된 사람을 뺐는지
 */
const stripFieldPeople = (field) => {
  let removedFixed = false;
  const emptyReaders = (circulation) => {
    if (!isRecord(circulation)) return circulation;
    if (circulation.mode === "fixed" && Array.isArray(circulation.users) && circulation.users.length > 0) removedFixed = true;
    return { ...circulation, users: [] };
  };
  if (isRecord(field.approvalLine)) {
    const steps = Array.isArray(field.approvalLine.steps) ? field.approvalLine.steps : [];
    field.approvalLine = {
      ...field.approvalLine,
      steps: steps.map(({ approver, ...step }) => {
        if (approver && step.mode === "fixed") removedFixed = true;
        return step;
      }),
    };
    if ("circulation" in field.approvalLine) field.approvalLine.circulation = emptyReaders(field.approvalLine.circulation);
  }
  if ("circulation" in field) field.circulation = emptyReaders(field.circulation);
  return removedFixed;
};

const exportField = (source, carries, notes) => {
  const field = {};
  if (source._id != null) field._id = String(source._id);
  for (const key of FIELD_KEYS) {
    if (source[key] !== undefined && source[key] !== null) field[key] = withoutInnerIds(source[key]);
  }
  if (!carries.people && stripFieldPeople(field)) notes.needsPeople = true;
  if (!carries.people && field.deposit) field.deposit = withoutAccount(field);
  // 보기 번호는 옮기지 않으므로, 보기의 금액은 번호가 없는 양식의 자리 번호(o1, o2 …)로 적는다
  if (field.deposit) field.deposit = movePrices(field.deposit, optionIdsOf(source), optionIdsOf({ options: field.options }));
  if (!carries.attachments) {
    delete field.attachments;
    // 안내 칸의 글에 박힌 그림 주소에도 학원 아이디와 파일 키가 들어 있다(#2822). 그림 자리는 남기고 주소만 비운다.
    if (typeof field.content === "string") field.content = withoutFileUrls(field.content);
  }
  if (!carries.dates && isRecord(field.validation)) {
    field.validation = Object.fromEntries(Object.entries(field.validation).filter(([key]) => !DATE_RANGE_KEYS.includes(key)));
  }
  return field;
};

/** 이어 쓸 활동은 이름으로만 옮긴다: 번호는 그 보드의 것이라 새 보드에서는 다른 활동을 가리키거나 없다 */
const exportNext = (source) => {
  const { title, label, when, map = [] } = source.settings.next;
  return { title, label, when, map: map.map(({ from, toLabel }) => ({ from, toLabel })) };
};

/** 멤버·작성 권한 목록에서 역할 묶음만 남긴다. 사람을 빼서 제한이 사라지면 알린다. */
const exportAccess = (access, carries, notes) => {
  if (!isRecord(access)) return undefined;
  const groups = Object.fromEntries(FORM_MEMBER_GROUPS.map((group) => [group, access.groups?.[group] === true]));
  const users = Array.isArray(access.users) ? access.users : [];
  if (carries.people) return { groups, users: withoutInnerIds(users) };
  const hasGroup = FORM_MEMBER_GROUPS.some((group) => groups[group]);
  if (users.length > 0 && !hasGroup) notes.lostRestriction = true;
  return hasGroup ? { groups, users: [] } : undefined;
};

/**
 * 저장된 활동을 옮길 모양으로.
 * 내려받기 파일은 예전 키(title·description·fields·rubrics·approvalGroups·settings)를 그대로 두고 kind·isDraft·members·writers와 칸 id를 더했다.
 *
 * @param {object} form AltForm 문서 또는 lean 객체
 * @param {"clone"|"file"|"template"} purpose
 * @returns {object} 옮길 모양(JSON으로 그대로 적을 수 있다)
 */
export const exportBoardActivity = (form, purpose) => {
  const carries = CARRIES[purpose];
  if (!carries) throw converterError("UNKNOWN_PURPOSE");
  const source = plainOf(form);
  if (!isRecord(source)) throw converterError("INVALID_ACTIVITY");
  const notes = { needsPeople: false, lostRestriction: false };

  const settings = {};
  for (const key of SETTING_KEYS) {
    if (!carries.dates && DATE_SETTING_KEYS.includes(key)) continue;
    const value = source.settings?.[key];
    if (value !== undefined && value !== null) settings[key] = key === "next" ? exportNext(source) : withoutInnerIds(value);
  }

  const exported = {
    title: source.title,
    description: source.description,
    fields: (source.fields || []).map((field) => exportField(field, carries, notes)),
    rubrics: withoutInnerIds(source.rubrics || []),
    approvalGroups: withoutInnerIds(source.approvalGroups || []).map((group) => (carries.people ? group : { ...group, members: [] })),
    settings,
    kind: source.kind === "app" ? "app" : "form",
  };
  const output = outputOf(source.output);
  // 문서에 박힌 그림도 안내 칸의 그림과 같이 주소만 비운다
  if (output) exported.output = carries.attachments ? output : { content: withoutFileUrls(output.content) };
  const members = exportAccess(source.members, carries, notes);
  if (!carries.access) return members ? { ...exported, members } : exported;

  const writers = exportAccess(source.writers, carries, notes);
  if (members) exported.members = members;
  if (writers) exported.writers = writers;
  // 사람을 빼서 범위가 넓어지거나(멤버 제한이 사람뿐이던 활동) 제출할 수 없게 되는(지정 결재자·회람 대상이 빈) 활동은 비공개로 싣는다.
  exported.isDraft = source.isDraft === true || notes.needsPeople || notes.lostRestriction;
  return exported;
};

/** 조건의 칸 id를 새 id로. 시스템 변수(_system_)와 모르는 id는 그대로 둔다. */
export const remapDisplayCondition = (cond, newIds) => {
  if (!cond || !Array.isArray(cond.conditions)) return cond;
  const plain = typeof cond.toObject === "function" ? cond.toObject() : cond;
  return {
    ...plain,
    conditions: plain.conditions.map(({ optionId, ...c }) => ({ ...c, fieldId: newIds.get(String(c.fieldId)) || c.fieldId })), // 보기 번호는 옮기지 않는다(새 활동에서 값으로 다시 찾음)
  };
};

/** 받은 첨부 목록. 이 학원의 양식 첨부 키가 아니면 거절한다(다른 학원 파일을 가리키는 활동을 만들지 않는다). */
const importAttachments = (attachments, { academyId, trusted }) => {
  if (!Array.isArray(attachments)) return undefined;
  const academyPrefix = academyId ? `${academyId}/` : "";
  const kept = attachments
    .filter((attachment) => attachment && attachment.originalName && attachment.key)
    .map((attachment) => {
      const key = String(attachment.key);
      if (!trusted && academyPrefix && (!key.startsWith(academyPrefix) || !isFormFileKey(key))) {
        throw converterError("INVALID_ATTACHMENT_KEY");
      }
      return {
        originalName: String(attachment.originalName),
        key,
        mimeType: attachment.mimeType ? String(attachment.mimeType) : "",
        size: typeof attachment.size === "number" ? attachment.size : undefined,
      };
    });
  return kept.length > 0 ? kept : undefined;
};

const importLinks = (links, { trusted }) => {
  if (!Array.isArray(links)) return undefined;
  const kept = links
    .filter((link) => link && link.url && (trusted || isHttpUrl(link.url)))
    .map((link) => ({
      title: link.title ? String(link.title) : "",
      url: String(link.url),
      ogTitle: link.ogTitle ? String(link.ogTitle) : "",
      ogDescription: link.ogDescription ? String(link.ogDescription) : "",
      ogImage: link.ogImage && (trusted || isHttpUrl(link.ogImage)) ? String(link.ogImage) : "",
    }));
  return kept.length > 0 ? kept : undefined;
};

const importRubrics = (rubrics) =>
  (Array.isArray(rubrics) ? rubrics : []).filter(isRecord).map((rubric) => ({
    id: rubric.id || crypto.randomUUID(),
    title: rubric.title,
    levels: (Array.isArray(rubric.levels) ? rubric.levels : []).filter(isRecord).map((level) => ({
      id: level.id || crypto.randomUUID(),
      label: level.label,
      description: level.description || "",
      points: level.points,
    })),
  }));

const importAccess = (access, { trusted }) => {
  if (!isRecord(access)) return undefined;
  return {
    groups: Object.fromEntries(FORM_MEMBER_GROUPS.map((group) => [group, access.groups?.[group] === true])),
    // 파일에 적힌 사람은 받지 않는다(받는 학원의 계정인지 알 수 없다). 복제는 같은 학원이라 그대로 옮긴다.
    users: trusted && Array.isArray(access.users) ? access.users : [],
  };
};

/**
 * 옮길 모양(내려받기 파일·템플릿·복제 원본)을 새 활동에 넣을 값으로.
 * 칸마다 새 id를 붙이고, 조건부 표시가 가리키는 칸 id를 새 id로 바꾼다(파일에 칸 id가 실려 있을 때).
 * 칸 id가 없는 예전 파일도 그대로 받는다.
 *
 * @param {object} portable
 * @param {{ academyId?: string, trusted?: boolean }} [options] trusted: 같은 학원에 저장돼 있던 활동(복제).
 *   첨부 키·링크 검사를 건너뛰고 멤버의 사람과 웹앱 종류를 그대로 받는다.
 * @returns {{ title: string, description: string, kind: "form"|"app", fields: object[], rubrics: object[], approvalGroups: object[], settings: object, isDraft: boolean, members?: object, writers?: object }}
 * @throws 변환기 오류(code: INVALID_FILE | UNSUPPORTED_KIND | INVALID_ATTACHMENT_KEY)
 */
export const importBoardActivity = (portable, options = {}) => {
  if (!isRecord(portable)) throw converterError("INVALID_FILE");
  if (portable.fields !== undefined && !Array.isArray(portable.fields)) throw converterError("INVALID_FILE");
  const trusted = options.trusted === true;
  // 웹앱 활동의 본문은 이 형식에 실리지 않는다. 보통 활동으로 바꿔 만들지 않고 거절한다.
  if (portable.kind === "app" && !trusted) throw converterError("UNSUPPORTED_KIND");

  const sources = (portable.fields || []).filter(isRecord);
  const newIds = new Map();
  const ids = sources.map((source) => {
    const id = crypto.randomUUID();
    if (source._id != null && !newIds.has(String(source._id))) newIds.set(String(source._id), id);
    return id;
  });

  const fields = sources.map((source, index) => {
    const field = { _id: ids[index] };
    for (const key of FIELD_KEYS) {
      if (source[key] !== undefined && source[key] !== null) field[key] = source[key];
    }
    if (field.displayCondition) field.displayCondition = remapDisplayCondition(field.displayCondition, newIds);
    if (field.validation?.calc) field.validation = remapCalc(field.validation, newIds);
    const attachments = importAttachments(source.attachments, { academyId: options.academyId, trusted });
    const links = importLinks(source.links, { trusted });
    if (attachments) field.attachments = attachments;
    else delete field.attachments;
    if (links) field.links = links;
    else delete field.links;
    // 파일·템플릿에 적힌 계좌는 받지 않는다: 남이 넣어 둔 계좌로 돈을 받게 되지 않도록 새로 적는다.
    const deposit = trusted ? depositOf(source) : withoutAccount(source);
    if (deposit) field.deposit = deposit;
    else delete field.deposit;
    return field;
  });

  const settings = {};
  for (const key of SETTING_KEYS) {
    const value = isRecord(portable.settings) ? portable.settings[key] : undefined;
    if (value !== undefined && value !== null) settings[key] = value;
  }
  if (settings.aiUse) settings.aiUse = aiUseOf(settings.aiUse);
  if (settings.next) settings.next = { ...settings.next, map: (Array.isArray(settings.next.map) ? settings.next.map : []).filter((one) => newIds.has(String(one?.from))).map((one) => ({ from: newIds.get(String(one.from)), toLabel: one.toLabel })) };
  const output = outputOf(portable.output);

  return {
    title: typeof portable.title === "string" ? portable.title : "",
    description: typeof portable.description === "string" ? portable.description : "",
    kind: portable.kind === "app" ? "app" : "form",
    fields,
    rubrics: importRubrics(portable.rubrics),
    approvalGroups: sanitizeApprovalGroups(portable.approvalGroups),
    settings,
    ...(output ? { output: { content: remapOutput(output.content, newIds) } } : {}),
    isDraft: portable.isDraft === true,
    members: importAccess(portable.members, { trusted }),
    writers: importAccess(portable.writers, { trusted }),
  };
};
