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
import { searchTimeText } from "./alterSearchSql.js";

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
    { name: "updated_at", type: "TEXT", comment: "마지막 수정 시각(한국)" },
    { name: "issue", type: "TEXT", comment: "출력 양식 문서 발급 설정(목록 행 「발급」 버튼 창). 빈 값이면 설정 없음" },
  ],
};

const ISSUE_VIEW = { live: "실시간", issued: "발급본만", both: "둘 다" };
const PICK_MODE = { pick: "고르기", fixed: "지정" };
const onOff = (value) => (value === true ? "켜짐" : "꺼짐");

/**
 * 발급 설정 한 줄(#1159 80R: 도구가 Form.issue를 읽지 않아 「확인할 수 없습니다」라 하고 편집 화면을 열라고 안내함).
 * 모양은 services/printForms.js sanitizeIssueSettings가 저장한 그대로: view·request·direct·approvalLine{steps, circulation}.
 */
// 바꾸는 곳을 값과 함께 싣는다(#1159 재검증): 열 설명에만 두었더니 답이 「관리자 양식 편집 화면」에서 바꾸라고 했다.
const ISSUE_WHERE = "바꾸는 곳 양식 목록 그 양식 줄의 「발급」 단추";

export const issueText = (issue) => {
  if (!issue || typeof issue !== "object" || !ISSUE_VIEW[issue.view]) return "";
  const steps = (issue.approvalLine?.steps || []).map((step, index) => {
    const who = step.mode === "fixed" && step.approver?.userName ? ` ${step.approver.userName}` : "";
    return `${index + 1}단계 ${step.label || ""}(${PICK_MODE[step.mode] || "고르기"}${who})`;
  });
  const circ = issue.approvalLine?.circulation || {};
  const circText = circ.mode === "fixed" ? `지정 ${(circ.users || []).length}명` : PICK_MODE[circ.mode] || "없음";
  return [
    `보기 ${ISSUE_VIEW[issue.view]}`,
    `신청 ${onOff(issue.request)}`,
    `바로 발급 ${onOff(issue.direct)}`,
    `결재선 ${steps.length ? steps.join(", ") : "없음"}`,
    `회람 ${circText}`,
    ISSUE_WHERE,
  ].join(" · ");
};

const idStr = (value) => String(value?._id ?? value ?? "");

/** 이 사용자가 양식 목록 화면에서 보는 관리자 양식 행. 관리자가 아니면 빈 표. 수정 시각은 다른 표처럼 학교 시각 글이다(zone이 없으면 서울). */
export const loadAdminFormRows = async ({ academyId, user, cap = 500, load, zone } = {}) => {
  if (!canManageAdminForms(user)) return [];
  const rows = load
    ? await load()
    : await Form(academyId).find({}).select("_id title type archived school userName updatedAt issue").sort({ updatedAt: -1 }).limit(cap).lean();
  return rows
    .filter((form) => canManageAdminForm(user, form))
    .map((form) => ({
      id: idStr(form),
      title: form.title || "",
      form_type: ADMIN_FORM_TYPE_LABELS[form.type] || "기타",
      archived: form.archived ? 1 : 0,
      author: form.userName || "",
      updated_at: searchTimeText(form.updatedAt, zone),
      issue: issueText(form.issue),
    }));
};
