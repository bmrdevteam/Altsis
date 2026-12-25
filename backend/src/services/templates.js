/**
 * 공용 템플릿 저장소(#2778). 루트 DB의 Template 모델을 읽고 쓰는 한 곳이다.
 * 누구에게 보이는지는 visibleTemplateFilter 하나가 정한다 — 목록·적용·삭제가 모두 이 조건으로 찾는다.
 */
import { Template, User } from "../models/index.js";
import { peopleUserIds, restoreBoardActivityPeople } from "./templateConverter/boardActivityPeople.js";
import { TEMPLATE_FORMAT_VERSION, TEMPLATE_KINDS, TEMPLATE_SCOPES } from "../constants/templates.js";
import { localeOfUser } from "./creatorLocale.js";

/** 본문 크기 상한. Mongo 문서 한도(16MB)보다 넉넉히 작게 잡는다(출력 양식은 그림이 본문에 들어 있어 클 수 있다). */
export const TEMPLATE_PAYLOAD_MAX_BYTES = 8 * 1024 * 1024;

/** 목록에 싣는 칸(본문 제외). */
const LIST_FIELDS = "kind title description locale version academyId scope createdBy createdByName createdAt updatedAt";

/**
 * 이 사람에게 보이는 템플릿의 조건.
 * 주인은 학원이다: 다른 학원의 템플릿은 공유 범위가 무엇이든 보이지 않는다.
 * 같은 학원 안에서는 「우리 학교」(school)는 모두에게, 「나만」(private)은 만든 사람에게만 보인다.
 * @param {{ _id: unknown, academyId: string }} user
 */
export const visibleTemplateFilter = (user) => ({
  academyId: String(user.academyId),
  $or: [{ scope: "school" }, { scope: "private", createdBy: String(user._id) }],
});

export const isTemplateKind = (kind) => TEMPLATE_KINDS.includes(kind);
export const isTemplateScope = (scope) => TEMPLATE_SCOPES.includes(scope);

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
 * @param {{ kinds?: string[] }} [options] 종류를 좁힐 때
 */
export const listTemplates = (user, { kinds } = {}) =>
  Template.find({ ...visibleTemplateFilter(user), ...(kinds ? { kind: { $in: kinds } } : {}) })
    .select(LIST_FIELDS)
    .sort({ createdAt: -1 })
    .lean();

/**
 * 미리 보기용: 보이는 템플릿 하나와 본문. 학원 안 사람 정보(localPeople)는 읽지 않는다.
 * 보이지 않으면 없는 것과 같이 null.
 */
export const findTemplateForPreview = (user, templateId) => Template.findOne({ ...visibleTemplateFilter(user), _id: templateId }).select(`${LIST_FIELDS} payload`).lean();

/** 보이는 템플릿 하나(본문 포함). 보이지 않으면 없는 것과 같이 null. */
export const findVisibleTemplate = (user, templateId) => Template.findOne({ ...visibleTemplateFilter(user), _id: templateId }).select("+localPeople").lean();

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

/** 만든 사람이거나, 학원 관리자가 「우리 학교」 템플릿을 지울 때. */
export const canRemoveTemplate = (user, template) =>
  String(template.createdBy) === String(user._id) || (user.auth === "admin" && template.scope === "school");

export const removeTemplate = (template) => Template.deleteOne({ _id: template._id });
