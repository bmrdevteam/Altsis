/**
 * 공용 템플릿 저장소(#2778). 루트 DB의 Template 모델을 읽고 쓰는 한 곳이다.
 * 누구에게 보이는지는 visibleTemplateFilter 하나가 정한다 — 목록·적용·삭제가 모두 이 조건으로 찾는다.
 * 학원 밖으로 나가는 템플릿(「전체」 꾸러미, #2798)에서 사람 정보를 빼는 일도 여기 한 곳(withoutPeople)이 한다.
 */
import { Template, User } from "../models/index.js";
import { peopleUserIds, restoreBoardActivityPeople } from "./templateConverter/boardActivityPeople.js";
import { GLOBAL_SCOPE, PACK, TEMPLATE_FORMAT_VERSION, TEMPLATE_KINDS, TEMPLATE_SAVE_SCOPES, TEMPLATE_SCOPES } from "../constants/templates.js";
import { localeOfUser } from "./creatorLocale.js";

/** 본문 크기 상한. Mongo 문서 한도(16MB)보다 넉넉히 작게 잡는다(출력 양식은 그림이 본문에 들어 있어 클 수 있다). */
export const TEMPLATE_PAYLOAD_MAX_BYTES = 8 * 1024 * 1024;

/** 목록에 싣는 칸(본문 제외). */
const LIST_FIELDS = "kind title description locale version academyId scope createdBy createdByName createdAt updatedAt";

/** 소유자가 「전체」로 올리거나 내릴 수 있는 꾸러미: 이미 「전체」이거나 어느 학원의 「우리 학교」. 「나만」은 만든 사람의 것이라 소유자에게도 보이지 않는다. */
const OWNER_PACK_SCOPES = Object.freeze([GLOBAL_SCOPE, "school"]);

export const isOwner = (user) => user?.auth === "owner";

/**
 * 이 사람에게 보이는 템플릿의 조건.
 * 주인은 학원이다: 다른 학원의 템플릿은 「전체」 꾸러미가 아니면 보이지 않는다.
 * 같은 학원 안에서는 「우리 학교」(school)는 모두에게, 「나만」(private)은 만든 사람에게만 보인다.
 * 「전체」(global, #2798)는 꾸러미만이다 — 다른 종류가 그 범위로 저장되어 있어도 학원 밖에 보이지 않는다.
 * 소유자는 학원에 속하지 않는다: 「전체」 꾸러미와, 「전체」로 올릴 수 있는 학원들의 「우리 학교」 꾸러미만 본다.
 * @param {{ _id: unknown, academyId: string, auth?: string }} user
 */
export const visibleTemplateFilter = (user) => {
  if (isOwner(user)) return { kind: PACK, scope: { $in: OWNER_PACK_SCOPES } };
  return {
    $or: [
      { academyId: String(user.academyId), $or: [{ scope: "school" }, { scope: "private", createdBy: String(user._id) }] },
      { kind: PACK, scope: GLOBAL_SCOPE },
    ],
  };
};

export const isTemplateKind = (kind) => TEMPLATE_KINDS.includes(kind);
/** 저장할 때 고를 수 있는 범위인지(「전체」는 아니다). */
export const isTemplateSaveScope = (scope) => TEMPLATE_SAVE_SCOPES.includes(scope);
export const isTemplateScope = (scope) => TEMPLATE_SCOPES.includes(scope);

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
 * @param {"private"|"school"} [input.scope]
 * @param {object} input.payload 변환기가 「템플릿」 쓰임으로 내보낸 본문
 * @param {object|null} [input.localPeople] 보드 활동의 사람 정보(학원 안에서만 되살린다)
 * @returns {Promise<{ template?: object, tooLarge?: boolean }>} 본문을 뺀 템플릿
 */
export const saveTemplate = async ({ user, kind, title, description = "", scope = "private", payload, localPeople }) => {
  if (Buffer.byteLength(JSON.stringify(payload), "utf8") > TEMPLATE_PAYLOAD_MAX_BYTES) return { tooLarge: true };
  const created = await Template.create({
    kind,
    title,
    description,
    locale: await localeOfUser(user),
    version: TEMPLATE_FORMAT_VERSION,
    academyId: String(user.academyId),
    scope,
    createdBy: String(user._id),
    createdByName: user.userName || "",
    payload,
    ...(localPeople ? { localPeople } : {}),
  });
  const { payload: _payload, localPeople: _people, __v, ...template } = created.toObject();
  return { template };
};

/**
 * 보이는 템플릿 목록(본문 제외, 새것부터).
 * @param {object} user
 * @param {{ kinds?: string[], scope?: string }} [options] 종류·범위를 좁힐 때
 */
export const listTemplates = async (user, { kinds, scope } = {}) => {
  const found = await Template.find({ $and: [visibleTemplateFilter(user), kinds ? { kind: { $in: kinds } } : {}, scope ? { scope } : {}] })
    .select(LIST_FIELDS)
    .sort({ createdAt: -1 })
    .lean();
  return found.map((template) => withoutPeople(user, template));
};

/**
 * 미리 보기용: 보이는 템플릿 하나와 본문. 학원 안 사람 정보(localPeople)는 읽지 않는다.
 * 보이지 않으면 없는 것과 같이 null.
 */
export const findTemplateForPreview = async (user, templateId) =>
  withoutPeople(user, await Template.findOne({ $and: [visibleTemplateFilter(user), { _id: templateId }] }).select(`${LIST_FIELDS} payload`).lean());

/** 보이는 템플릿 하나(본문 포함). 보이지 않으면 없는 것과 같이 null. 다른 학원의 것이면 사람 정보가 없다. */
export const findVisibleTemplate = async (user, templateId) =>
  withoutPeople(user, await Template.findOne({ $and: [visibleTemplateFilter(user), { _id: templateId }] }).select("+localPeople").lean());

/**
 * 「전체」 꾸러미 하나(본문 포함, 사람 정보 없음). 학원을 추가하며 적용할 때 쓴다(services/academyStarter.js).
 * @param {string} templateId
 */
export const findGlobalPack = (templateId) => Template.findOne({ _id: templateId, kind: PACK, scope: GLOBAL_SCOPE }).select("kind title version academyId scope payload").lean();

/**
 * 꾸러미를 「전체」로 올리거나 「우리 학교」로 내린다(#2798). 부르는 쪽이 소유자인지 본다.
 * 「전체」는 꾸러미만 된다. 올릴 때 학원 안 사람 정보 칸을 지운다(꾸러미에는 원래 없지만, 학원 밖으로 나가는 문서에 남지 않게 한 번 더 막는다).
 * @param {string} templateId
 * @param {"global"|"school"} scope
 * @returns {Promise<{ template?: object, notFound?: boolean, notPack?: boolean }>} 본문을 뺀 템플릿
 */
export const setPackScope = async (templateId, scope) => {
  const found = await Template.findOne({ _id: templateId, scope: { $in: OWNER_PACK_SCOPES } }).select("kind").lean();
  if (!found) return { notFound: true };
  if (found.kind !== PACK) return { notPack: true };
  const template = await Template.findOneAndUpdate(
    { _id: templateId, kind: PACK, scope: { $in: OWNER_PACK_SCOPES } },
    { $set: { scope }, ...(scope === GLOBAL_SCOPE ? { $unset: { localPeople: "" } } : {}) },
    { new: true, runValidators: true }
  )
    .select(LIST_FIELDS)
    .lean();
  if (!template) return { notFound: true };
  return { template: stripPeople(template) };
};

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

/**
 * 「전체」 꾸러미는 소유자만 지운다(만든 사람·학원 관리자는 못 지운다 — 다른 학원이 쓰고 있다).
 * 그 밖에는 만든 사람이거나, 학원 관리자가 「우리 학교」 템플릿을 지울 때.
 */
export const canRemoveTemplate = (user, template) => {
  if (template.scope === GLOBAL_SCOPE) return isOwner(user);
  if (isOwner(user)) return false;
  return String(template.createdBy) === String(user._id) || (user.auth === "admin" && template.scope === "school");
};

export const removeTemplate = (template) => Template.deleteOne({ _id: template._id });
