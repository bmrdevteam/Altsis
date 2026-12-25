/**
 * Template namespace
 * @namespace Models.Template
 * @version 1.0.0
 *
 * @description 공용 템플릿(#2778). 학원 DB가 아니라 루트 DB에 둔다 — 뒤 단계에서 학원 밖으로 나눌 수 있게.
 * 주인은 만든 사람이 아니라 만든 학원(academyId)이다. 누구에게 보이는지는 services/templates.js의 visibleTemplateFilter 한 곳이 정한다.
 * 본문(payload)은 변환기(services/templateConverter)가 「템플릿」 쓰임으로 내보낸 것이라 응답·사람 정보·첨부 파일 키·날짜가 없다.
 * | Indexes                         | Properties |
 * | :-----                          | ---------- |
 * | academyId_1_scope_1_kind_1      | COMPOUND   |
 * | scope_1_kind_1                  | COMPOUND   | 「전체」 템플릿(#2798·#2801)은 학원을 가리지 않고 찾는다
 */
import mongoose from "mongoose";
import { root as conn } from "../_database/mongodb/root.js";
import { TEMPLATE_CATEGORIES, TEMPLATE_FORMAT_VERSION, TEMPLATE_KINDS, TEMPLATE_SCOPES } from "../constants/templates.js";
import { DEFAULT_LOCALE, SUPPORTED_LOCALES } from "../utils/locale.js";

/**
 * @memberof Models.Template
 * @typedef TTemplate
 *
 * @prop {string} kind - 종류: boardActivity | timetable | syllabus | print | pack(꾸러미, #2791) | boardPost(보드 문서) | board(보드, #2822)
 * @prop {string} title - 이름
 * @prop {string} description - 설명
 * @prop {string} [category] - 분류(#2813): request | lesson | record | survey | etc. 보드 활동 템플릿에만 있고, 없으면 화면이 「기타」로 묶는다
 * @prop {number} useCount - 적용한 횟수(#2813). 칸이 없는 옛 문서는 0으로 본다
 * @prop {string} locale - 언어: ko | en
 * @prop {number} version - 본문 형식 버전
 * @prop {number} revision - 버전(#2818): 작성자가 내용을 바꿀 때마다 하나 오른다. 칸이 없는 옛 문서는 1로 본다
 * @prop {string} academyId - 만든 학원(주인)
 * @prop {string} scope - 공유 범위: private(나만) | school(아카데미 = 만든 학원) | global(전체 = 모든 학원, #2798·#2801)
 * @prop {Date} [publishRequestedAt] - 쓰지 않는다(#2818). 옛 「공개 요청」(#2801)의 표시로, 남은 것은 시작할 때 지운다(migrations/templatePublishRequests.js).
 *   읽지도 내보내지도 않으며, 지울 수 있게 칸만 남겨 둔다
 * @prop {string} createdBy - 작성자의 user._id(글자). 「나만」을 가리고 작성자인지 볼 때 쓴다. 다른 학원에는 내보내지 않는다
 * @prop {string} createdByName - 작성자 이름. 「전체」에서도 보인다(#2818). 주인이 루트면(기본 템플릿·소유자가 올린 것) 「Altsis」로 내보낸다(services/templates.js)
 * @prop {Object} payload - 변환기가 내보낸 본문
 * @prop {Object} [localPeople] - 보드 활동의 결재자·회람 대상·결재 그룹 구성원(services/templateConverter/boardActivityPeople.js).
 *   본문과 따로 두는 학원 안 정보다: 만든 학원에서 적용할 때만 되살리고, API로 내보내지 않으며, 본문을 학원 밖으로 보낼 때 함께 보내지 않는다.
 */
export const templateSchema = mongoose.Schema(
  {
    kind: { type: String, enum: TEMPLATE_KINDS, required: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, default: "", maxlength: 1000 },
    category: { type: String, enum: TEMPLATE_CATEGORIES },
    useCount: { type: Number, default: 0, min: 0 },
    locale: { type: String, enum: SUPPORTED_LOCALES, default: DEFAULT_LOCALE },
    version: { type: Number, default: TEMPLATE_FORMAT_VERSION },
    revision: { type: Number, default: 1, min: 1 },
    academyId: { type: String, required: true },
    scope: { type: String, enum: TEMPLATE_SCOPES, default: "private" },
    createdBy: { type: String, required: true },
    createdByName: { type: String, default: "" },
    payload: { type: mongoose.Schema.Types.Mixed, required: true },
    localPeople: { type: mongoose.Schema.Types.Mixed, select: false },
    publishRequestedAt: { type: Date },
  },
  { timestamps: true, minimize: false }
);

templateSchema.index({ academyId: 1, scope: 1, kind: 1 });
templateSchema.index({ scope: 1, kind: 1 });

export const Template =
  process.env.NODE_ENV?.trim() !== "test"
    ? conn?.model("Template", templateSchema)
    : {};
