/**
 * 공용 템플릿 저장소(#2778). 루트 DB의 Template 모델을 읽고 쓰는 한 곳이다.
 * 누구에게 보이는지는 visibleTemplateFilter 하나가 정한다 — 목록·적용·삭제가 모두 이 조건으로 찾는다.
 * 학원 밖으로 나가는 템플릿(「전체」, #2798·#2801)에서 사람 정보를 빼는 일도 여기 한 곳(withoutPeople)이 한다.
 * 「전체」로 올리고 내리기(setTemplateScope)와 「공개 요청」(setPublishRequest)도 종류를 가리지 않고 여기 한 곳이다.
 */
import { logger } from "../log/logger.js";
import { Template, User } from "../models/index.js";
import { peopleUserIds, restoreBoardActivityPeople } from "./templateConverter/boardActivityPeople.js";
import { BOARD_ACTIVITY, GLOBAL_KINDS, GLOBAL_SCOPE, PACK, PUBLISH_REQUEST_SCOPE, TEMPLATE_FORMAT_VERSION, TEMPLATE_KINDS, TEMPLATE_SAVE_SCOPES, TEMPLATE_SCOPES, templateCategoryOf } from "../constants/templates.js";
import { SUPPORTED_LOCALES } from "../utils/locale.js";
import { hasAnySchoolManagerRole } from "../utils/schoolManager.js";
import { localeOfUser } from "./creatorLocale.js";

/** 본문 크기 상한. Mongo 문서 한도(16MB)보다 넉넉히 작게 잡는다(출력 양식은 그림이 본문에 들어 있어 클 수 있다). */
export const TEMPLATE_PAYLOAD_MAX_BYTES = 8 * 1024 * 1024;

/** 목록에 싣는 칸(본문 제외). */
const LIST_FIELDS = "kind title description category useCount locale version academyId scope publishRequestedAt createdBy createdByName createdAt updatedAt";

/**
 * 목록에 함께 싣는 본문의 한 조각(#2813, 응답의 `peek`): 카드의 작은 미리 보기와 특징 표시를 화면이 계산할 만큼만 고른다.
 * 본문 전체는 싣지 않는다 — 그림이 든 출력 양식은 수 MB일 수 있다. 여기서 고르는 것은 글과 설정뿐이다.
 *  - 보드 활동: 칸의 이름·종류·순서·겹침 방지·결재 단계·받는 요일, 설정, 채점 기준표의 이름
 *  - 관리자 양식: 블록의 종류와 글, 표 칸의 글·칸 이름·연결한 자료
 *  - 꾸러미: 담긴 것의 이름
 * 화면의 계산(frontend components/template/templateTraits.ts 등)이 읽는 칸이 늘면 여기에도 더한다.
 */
const PEEK_PATHS = Object.freeze([
  "payload.kind",
  "payload.settings",
  "payload.rubrics.id",
  "payload.rubrics.title",
  ...["_id", "label", "type", "order", "required", "duplicateCheck", "approvalLine.steps.label", "approvalLine.steps.order", "validation.allowedDays"].map((key) => `payload.fields.${key}`),
  "payload.type",
  ...["id", "type", "data.text", "data.table.type", "data.table.name", "data.table.dataText", "data.table.data.text"].map((key) => `payload.data.${key}`),
  "payload.formArchive.label",
  "payload.formEvaluation.label",
  "payload.forms.type",
  "payload.forms.title",
]);
const LIST_WITH_PEEK = [LIST_FIELDS, ...PEEK_PATHS].join(" ");
/** 조각으로 읽은 본문을 `peek`으로 옮긴다(`payload`는 본문 전체일 때만 쓰는 이름이다). */
const withPeek = ({ payload, ...template }) => ({ ...template, peek: payload || {} });

export const isOwner = (user) => user?.auth === "owner";

/** 「전체」(#2798·#2801): 모든 학원에 보인다. 종류가 조건에 들어 있어, 목록 밖의 종류는 범위가 「전체」로 저장되어 있어도 학원 밖에 보이지 않는다. */
const globalTemplates = () => ({ scope: GLOBAL_SCOPE, kind: { $in: [...GLOBAL_KINDS] } });
/**
 * 소유자가 「전체」로 올릴 수 있는 것: 학원이 「공개 요청」을 한 「우리 학교」 템플릿(종류 무관, #2801)과,
 * #2798부터 요청 없이 올려 온 「우리 학교」 꾸러미. 「나만」은 만든 사람의 것이라 소유자에게도 보이지 않는다.
 */
const raisableTemplates = () => ({ scope: PUBLISH_REQUEST_SCOPE, kind: { $in: [...GLOBAL_KINDS] }, $or: [{ publishRequestedAt: { $type: "date" } }, { kind: PACK }] });
/** 조건은 부를 때마다 새로 만든다(mongoose가 조건 객체를 고쳐 쓴다). */
const ownerTemplates = () => ({ $or: [globalTemplates(), raisableTemplates()] });

/**
 * 이 사람에게 보이는 템플릿의 조건.
 * 주인은 학원이다: 다른 학원의 템플릿은 「전체」가 아니면 보이지 않는다.
 * 같은 학원 안에서는 「우리 학교」(school)는 모두에게, 「나만」(private)은 만든 사람에게만 보인다.
 * 소유자는 학원에 속하지 않는다: 「전체」와, 「전체」로 올릴 수 있는 것(공개 요청이 온 것, 학원들의 「우리 학교」 꾸러미)만 본다.
 * @param {{ _id: unknown, academyId: string, auth?: string }} user
 */
export const visibleTemplateFilter = (user) => {
  if (isOwner(user)) return ownerTemplates();
  return {
    $or: [
      { academyId: String(user.academyId), $or: [{ scope: "school" }, { scope: "private", createdBy: String(user._id) }] },
      globalTemplates(),
    ],
  };
};

/**
 * 관리자 양식(시간표·강의계획서·출력)과 꾸러미는 양식 화면과 같이 학교 관리자만 다룬다. 꾸러미는 대상 학교의 관리자인지도 서비스가 본다.
 * 소유자는 종류를 가리지 않고 본다(#2801: 「공개 템플릿」 관리). 소유자에게 무엇이 보이는지는 visibleTemplateFilter가 정하고, 저장·적용은 하지 못한다.
 */
export const canUseTemplateKind = (user, kind) => isOwner(user) || kind === BOARD_ACTIVITY || hasAnySchoolManagerRole(user);

export const isTemplateKind = (kind) => TEMPLATE_KINDS.includes(kind);
/** 저장할 때 고를 수 있는 범위인지(「전체」는 아니다). */
export const isTemplateSaveScope = (scope) => TEMPLATE_SAVE_SCOPES.includes(scope);
export const isTemplateScope = (scope) => TEMPLATE_SCOPES.includes(scope);
export const isTemplateLocale = (locale) => SUPPORTED_LOCALES.includes(locale);

/**
 * 만든 학원 밖의 사람(다른 학원의 학교 관리자, 소유자)에게 줄 때 사람 정보를 뺀다:
 * 만든 사람의 번호·이름, 학원 안 사람 정보(localPeople). 본문에는 처음부터 사람이 없다(변환기).
 * @param {object} user
 * @param {object|null} template lean 문서
 */
const stripPeople = ({ createdBy: _createdBy, createdByName: _createdByName, localPeople: _localPeople, ...rest }) => rest;
const withoutPeople = (user, template) => (!template || String(template.academyId) === String(user.academyId) ? template : stripPeople(template));

/**
 * @param {object} input
 * @param {object} input.user 만든 사람. 주인은 이 사람의 학원이다
 * @param {string} input.kind
 * @param {string} input.title
 * @param {string} [input.description]
 * @param {string} [input.category] 분류(#2813). 보드 활동이고 목록 안의 값일 때만 저장한다
 * @param {"private"|"school"} [input.scope]
 * @param {object} input.payload 변환기가 「템플릿」 쓰임으로 내보낸 본문
 * @param {object|null} [input.localPeople] 보드 활동의 사람 정보(학원 안에서만 되살린다)
 * @param {boolean} [input.publishRequest] 「공개 요청」과 함께 저장(#2801). 범위가 「우리 학교」일 때만 부른다
 * @returns {Promise<{ template?: object, tooLarge?: boolean }>} 본문을 뺀 템플릿
 */
export const saveTemplate = async ({ user, kind, title, description = "", category, scope = "private", payload, localPeople, publishRequest = false }) => {
  if (Buffer.byteLength(JSON.stringify(payload), "utf8") > TEMPLATE_PAYLOAD_MAX_BYTES) return { tooLarge: true };
  const created = await Template.create({
    kind,
    title,
    description,
    ...(templateCategoryOf(kind, category) ? { category } : {}),
    locale: await localeOfUser(user),
    version: TEMPLATE_FORMAT_VERSION,
    academyId: String(user.academyId),
    scope,
    createdBy: String(user._id),
    createdByName: user.userName || "",
    payload,
    ...(localPeople ? { localPeople } : {}),
    ...(publishRequest ? { publishRequestedAt: new Date() } : {}),
  });
  const { payload: _payload, localPeople: _people, __v, ...template } = created.toObject();
  return { template };
};

/**
 * 같은 템플릿으로 보는 조건(#2804): 들어갈 자리(범위)에 같은 이름·종류·언어가 있는가.
 * 「전체」는 학원을 가리지 않고, 「우리 학교」는 그 학원 안에서, 「나만」은 그 사람의 것 안에서 본다.
 */
const sameTemplateFilter = ({ user, scope, kind, title, locale }) => ({
  scope,
  kind,
  title,
  locale,
  ...(scope === GLOBAL_SCOPE ? {} : { academyId: String(user.academyId) }),
  ...(scope === "private" ? { createdBy: String(user._id) } : {}),
});

/**
 * 올린 파일·기본 템플릿을 템플릿으로 넣는다(#2804). **덮어쓰지 않는다**: 같은 자리에 같은 이름·종류·언어가 있으면 아무것도 쓰지 않는다.
 * 「없을 때만 넣기」를 갱신 하나($setOnInsert)로 해서, 이미 있는 문서는 어떤 칸도(고친 시각도) 바뀌지 않는다.
 * 본문은 부르는 쪽이 변환기의 받기 검사(templateConverter/templateFile.js)를 거친 것을 준다. 범위를 고를 권한도 부르는 쪽이 본다.
 * @param {object} input
 * @param {object} input.user 올린 사람. 주인은 이 사람의 학원이다(소유자면 루트)
 * @param {string} input.kind
 * @param {string} input.title
 * @param {string} [input.description]
 * @param {string} [input.category] 파일에 적힌 분류(#2813)
 * @param {"ko"|"en"} [input.locale] 파일에 적힌 언어. 없으면 올린 사람의 화면 언어
 * @param {"private"|"school"|"global"} input.scope
 * @param {object} input.payload
 * @returns {Promise<{ template?: object, exists?: boolean, tooLarge?: boolean }>} 본문을 뺀 템플릿
 */
export const addTemplateIfNew = async ({ user, kind, title, description = "", category, locale, scope, payload }) => {
  if (Buffer.byteLength(JSON.stringify(payload), "utf8") > TEMPLATE_PAYLOAD_MAX_BYTES) return { tooLarge: true };
  const same = sameTemplateFilter({ user, scope, kind, title, locale: locale || (await localeOfUser(user)) });
  const now = new Date();
  const values = { description, ...(templateCategoryOf(kind, category) ? { category } : {}), useCount: 0, version: TEMPLATE_FORMAT_VERSION, academyId: String(user.academyId), createdBy: String(user._id), createdByName: user.userName || "", payload, createdAt: now, updatedAt: now };
  // 조건에 든 칸은 넣을 때 조건의 값으로 채워진다. 같은 칸을 두 번 적지 않는다.
  const onInsert = Object.fromEntries(Object.entries(values).filter(([key]) => !(key in same)));
  const written = await Template.updateOne(same, { $setOnInsert: onInsert }, { upsert: true, timestamps: false, runValidators: true });
  if (!written.upsertedId) return { exists: true };
  return { template: await Template.findById(written.upsertedId).select(LIST_FIELDS).lean() };
};

/**
 * 보이는 템플릿 목록(새것부터). 본문은 싣지 않고, 카드가 쓸 조각만 `peek`으로 싣는다(PEEK_PATHS).
 * @param {object} user
 * @param {{ kinds?: string[], scopes?: string[], locale?: string }} [options] 종류·범위·언어(#2801)를 좁힐 때
 */
export const listTemplates = async (user, { kinds, scopes, locale } = {}) => {
  const found = await Template.find({ $and: [visibleTemplateFilter(user), kinds ? { kind: { $in: kinds } } : {}, scopes ? { scope: { $in: scopes } } : {}, locale ? { locale } : {}] })
    .select(LIST_WITH_PEEK)
    .sort({ createdAt: -1 })
    .lean();
  return found.map((template) => withPeek(withoutPeople(user, template)));
};

/**
 * 미리 보기용: 보이는 템플릿 하나와 본문. 학원 안 사람 정보(localPeople)는 읽지 않는다.
 * 보이지 않으면 없는 것과 같이 null.
 */
export const findTemplateForPreview = async (user, templateId) =>
  withoutPeople(user, await Template.findOne({ $and: [visibleTemplateFilter(user), { _id: templateId }] }).select(`${LIST_FIELDS} payload`).lean());

/** 보이는 템플릿 하나(본문 포함). 보이지 않으면 없는 것과 같이 null. 다른 학원의 것이면 사람 정보가 없다(소유자에게도 없다). */
export const findVisibleTemplate = async (user, templateId) =>
  withoutPeople(user, await Template.findOne({ $and: [visibleTemplateFilter(user), { _id: templateId }] }).select("+localPeople").lean());

/**
 * 「전체」 꾸러미 하나(본문 포함, 사람 정보 없음). 학원을 추가하며 적용할 때 쓴다(services/academyStarter.js).
 * @param {string} templateId
 */
export const findGlobalPack = (templateId) => Template.findOne({ _id: templateId, kind: PACK, scope: GLOBAL_SCOPE }).select("kind title version academyId scope payload").lean();

/**
 * 학원 관리자가 학교를 추가하며 고를 수 있는 꾸러미 하나(#2808, 본문 포함): 내 학원의 「우리 학교」 꾸러미와 「전체」 꾸러미.
 * 「나만」 꾸러미는 만든 사람의 것이라 시작 양식으로 쓰지 않는다. 보이지 않으면 null. 다른 학원의 것이면 사람 정보가 없다.
 * @param {object} user
 * @param {string} templateId
 */
export const findStarterPackFor = async (user, templateId) =>
  withoutPeople(
    user,
    await Template.findOne({ $and: [visibleTemplateFilter(user), { _id: templateId, kind: PACK, scope: { $in: [PUBLISH_REQUEST_SCOPE, GLOBAL_SCOPE] } }] })
      .select("kind title version academyId scope payload")
      .lean()
  );

/**
 * 소유자가 올리거나 내리려는 템플릿 하나(본문 포함, 사람 정보 없음). 소유자에게 보이지 않으면 null.
 * 올리기 전의 이름 검사가 이 본문을 읽는다.
 * @param {string} templateId
 */
export const findOwnerTemplate = async (templateId) => {
  const found = await Template.findOne({ $and: [ownerTemplates(), { _id: templateId }] }).select(`${LIST_FIELDS} payload`).lean();
  return found ? stripPeople(found) : null;
};

/**
 * 템플릿을 「전체」로 올리거나 「우리 학교」로 내린다(#2798 꾸러미, #2801 보드 활동·관리자 양식). 부르는 쪽이 소유자인지 본다.
 * 소유자에게 보이는 것(공개 요청이 온 것, 「우리 학교」 꾸러미, 이미 「전체」인 것)만 바꾼다. 어느 쪽으로 바꾸든 요청 표시는 지운다.
 * 올릴 때 학원 안 사람 정보 칸(localPeople)을 지운다 — 학원 밖에 보이는 문서에 사람이 남지 않게 한다.
 * 그래서 내린 뒤 만든 학원에서 적용해도 결재자·회람 대상은 되살아나지 않는다(다시 지정한다).
 * @param {string} templateId
 * @param {"global"|"school"} scope
 * @returns {Promise<{ template?: object, notFound?: boolean }>} 본문과 만든 사람을 뺀 템플릿
 */
export const setTemplateScope = async (templateId, scope) => {
  const template = await Template.findOneAndUpdate(
    { $and: [ownerTemplates(), { _id: templateId }] },
    { $set: { scope }, $unset: { publishRequestedAt: "", ...(scope === GLOBAL_SCOPE ? { localPeople: "" } : {}) } },
    { new: true, runValidators: true }
  )
    .select(LIST_FIELDS)
    .lean();
  if (!template) return { notFound: true };
  return { template: stripPeople(template) };
};

/**
 * 「공개 요청」(#2801)을 하거나 거둔다. 「우리 학교」 템플릿만 된다(그 사이 범위가 바뀌었으면 아무것도 쓰지 않는다).
 * 부르는 쪽이 권한(canRequestPublish)을 본다.
 * @param {object} user 응답에서 사람 정보를 뺄지 정한다(소유자·다른 학원)
 * @param {string} templateId
 * @param {boolean} requested
 * @returns {Promise<object|null>} 본문을 뺀 템플릿. 바꾸지 못했으면 null
 */
export const setPublishRequest = async (user, templateId, requested) =>
  withoutPeople(
    user,
    await Template.findOneAndUpdate({ _id: templateId, scope: PUBLISH_REQUEST_SCOPE }, requested ? { $set: { publishRequestedAt: new Date() } } : { $unset: { publishRequestedAt: "" } }, { new: true })
      .select(LIST_FIELDS)
      .lean()
  );

/**
 * 적용할 본문. 만든 학원에서 적용하면 보관해 둔 결재자·회람 대상·결재 그룹 구성원을 되살린다.
 * 지금도 그 학원에 있고 활성인 계정만 되살린다(이름은 지금 이름으로). 떠난 계정의 자리는 비워 두고 수를 알린다.
 * @param {object} user 적용하는 사람
 * @param {object} template findVisibleTemplate의 결과
 * @returns {Promise<{ portable: object, restored: number, missing: number }>}
 */
export const payloadForApply = async (user, template) => {
  const people = template.localPeople;
  if (!people || String(template.academyId) !== String(user.academyId)) return { portable: template.payload, restored: 0, missing: 0 };
  const accounts = await User(user.academyId)
    .find({ _id: { $in: peopleUserIds(people) }, isActive: { $ne: false } })
    .select("userId userName")
    .lean();
  const byId = new Map(accounts.map((account) => [String(account._id), account]));
  return restoreBoardActivityPeople(template.payload, people, (person) => {
    const account = byId.get(String(person.user));
    return account && account.userId === person.userId ? { user: String(account._id), userId: account.userId, userName: account.userName } : null;
  });
};

/** 만든 사람이거나, 「우리 학교」 템플릿을 다루는 학원 관리자. 소유자는 학원의 사람이 아니다. */
const isKeeper = (user, template) => !isOwner(user) && (String(template.createdBy) === String(user._id) || (user.auth === "admin" && template.scope === "school"));

/**
 * 「전체」 템플릿은 소유자만 지운다(만든 사람·학원 관리자는 못 지운다 — 다른 학원이 쓰고 있다).
 * 그 밖에는 만든 사람이거나, 학원 관리자가 「우리 학교」 템플릿을 지울 때. 소유자는 학원의 템플릿을 지우지 못한다.
 */
export const canRemoveTemplate = (user, template) => (template.scope === GLOBAL_SCOPE ? isOwner(user) : isKeeper(user, template));

/**
 * 「공개 요청」(#2801)을 하거나 거둘 수 있는지. 「우리 학교」 템플릿을 지울 수 있는 사람(만든 사람, 학원 관리자)과 같다.
 * 소유자는 요청을 하지는 못하고 거절(거두기)만 한다.
 * @param {object} user
 * @param {object} template findVisibleTemplate의 결과
 * @param {boolean} requested
 */
export const canRequestPublish = (user, template, requested) => {
  if (template.scope !== PUBLISH_REQUEST_SCOPE) return false;
  return isOwner(user) ? !requested : isKeeper(user, template);
};

export const removeTemplate = (template) => Template.deleteOne({ _id: template._id });

/**
 * 사용 횟수(#2813)를 하나 올린다. 템플릿을 적용해 양식이 생긴 뒤에 부른다.
 * 고친 시각(updatedAt)은 건드리지 않는다 — 내용이 바뀐 것이 아니다. 세지 못해도 적용은 이미 끝났으므로 던지지 않고 적어 둔다.
 * @param {unknown} templateId
 */
export const countTemplateUse = async (templateId) => {
  try {
    await Template.updateOne({ _id: templateId }, { $inc: { useCount: 1 } }, { timestamps: false });
  } catch (err) {
    logger.error(`[templates] use count failed (template: ${templateId}): ${err.message}`);
  }
};

/** #2813 전의 기본 템플릿은 분류 칸이 없어 설명 앞에 구분을 적었다. 그 머리말들. */
const LEGACY_DESCRIPTION_HEADS = Object.freeze(["행정 · ", "교육 · "]);

/**
 * #2813 전에 넣은 기본 템플릿(「전체」, 같은 이름·종류·언어)에 분류를 채우고 설명의 옛 머리말을 뗀다. 본문과 이름은 건드리지 않는다.
 * 옛 기본 템플릿 그대로인 것만 고친다: 분류가 없고, 설명이 옛 머리말(「행정 · 」「교육 · 」)에 지금 설명을 붙인 글자와 같을 때.
 * 소유자가 설명을 고쳤거나 같은 이름으로 따로 올린 템플릿, 이미 분류가 있는 템플릿은 어떤 칸도 바뀌지 않는다(「덮어쓰지 않는다」).
 * @param {{ kind: string, title: string, locale: string, category?: string, description?: string }} seed
 */
export const fillDefaultTemplate = async ({ kind, title, locale, category, description = "" }) => {
  if (!templateCategoryOf(kind, category) || !description) return;
  const legacy = LEGACY_DESCRIPTION_HEADS.map((head) => `${head}${description}`);
  await Template.updateOne({ scope: GLOBAL_SCOPE, kind, title, locale, category: { $exists: false }, description: { $in: legacy } }, { $set: { category, description } }, { timestamps: false, runValidators: true });
};
