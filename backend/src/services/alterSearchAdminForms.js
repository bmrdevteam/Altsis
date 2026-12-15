/**
 * 학사 검색의 관리자 양식 표(#1242).
 * 양식 목록 화면에서 "'[Muse 시험]'이 들어간 양식을 찾아 제목과 질문 수"를 물으면 검색에는 보드 활동 양식 표(forms)만 있어
 * 화면에 보이는 관리자 양식(시간표·강의계획서·출력 틀)을 빠뜨렸다. 관리자 양식 표를 따로 두고, 화면 API와 같은 권한
 * (policy/formAdminAccess.js: 학교 관리자, 양식에 학교가 있으면 그 학교 관리자)으로 거른다. 관리자 양식은 답을 받지 않아
 * 질문이 없다(#1184): 질문 수를 지어내지 않게 표 설명과 열에 적는다.
 */

import { Form } from "../models/index.js";
import { canManageAdminForm, canManageAdminForms } from "../alter/policy/formAdminAccess.js";
import { ADMIN_FORM_TYPE_LABELS } from "../alter/tools/lib/adminForms.js";

export const ADMIN_FORMS_TABLE = {
  name: "admin_forms",
  description:
    "관리자 양식(시간표·강의계획서·출력 틀, 양식 목록 화면). 답을 받지 않아 질문이 없습니다. 답 받는 신청서·설문은 forms 표. 종류 없이 「양식」만 물으면 forms 표도 함께 찾아 두 종류를 나눠 답하세요. 학교 관리자만 보입니다.",
  columns: [
    { name: "id", type: "TEXT", comment: "양식 id(주소를 물으면 고름)" },
    { name: "title", type: "TEXT", comment: "제목" },
    { name: "form_type", type: "TEXT", comment: "종류(시간표·강의계획서·출력·기타)" },
    { name: "archived", type: "INTEGER", comment: "보관됨 1/0" },
    { name: "author", type: "TEXT", comment: "작성자" },
    { name: "updated_at", type: "TEXT", comment: "마지막 수정" },
  ],
};

const idStr = (value) => String(value?._id ?? value ?? "");

/** 이 사용자가 양식 목록 화면에서 보는 관리자 양식 행. 관리자가 아니면 빈 표. */
export const loadAdminFormRows = async ({ academyId, user, cap = 500, load } = {}) => {
  if (!canManageAdminForms(user)) return [];
  const rows = load
    ? await load()
    : await Form(academyId).find({}).select("_id title type archived school userName updatedAt").sort({ updatedAt: -1 }).limit(cap).lean();
  return rows
    .filter((form) => canManageAdminForm(user, form))
    .map((form) => ({
      id: idStr(form),
      title: form.title || "",
      form_type: ADMIN_FORM_TYPE_LABELS[form.type] || "기타",
      archived: form.archived ? 1 : 0,
      author: form.userName || "",
      updated_at: form.updatedAt ? new Date(form.updatedAt).toISOString() : "",
    }));
};
