/**
 * 공용 템플릿 저장소(#2778). 루트 DB의 Template 모델을 읽고 쓰는 한 곳이다.
 * 누구에게 보이는지는 visibleTemplateFilter 하나가 정한다 — 목록·적용·삭제가 모두 이 조건으로 찾는다.
 */
import { Template } from "../models/index.js";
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
 * @returns {Promise<{ template?: object, tooLarge?: boolean }>} 본문을 뺀 템플릿
 */
export const saveTemplate = async ({ user, kind, title, description = "", scope = "private", payload }) => {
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
  });
  const { payload: _payload, __v, ...template } = created.toObject();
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

/** 보이는 템플릿 하나(본문 포함). 보이지 않으면 없는 것과 같이 null. */
export const findVisibleTemplate = (user, templateId) => Template.findOne({ ...visibleTemplateFilter(user), _id: templateId }).lean();

/** 만든 사람이거나, 학원 관리자가 「우리 학교」 템플릿을 지울 때. */
export const canRemoveTemplate = (user, template) =>
  String(template.createdBy) === String(user._id) || (user.auth === "admin" && template.scope === "school");

export const removeTemplate = (template) => Template.deleteOne({ _id: template._id });
