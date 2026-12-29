/**
 * 응답 초안이 참고할 「내가 전에 낸 응답」(2026-12-22 사용자: 「기안은 이전에 제출했던 응답들을 참고해서 작성해야 품질이 좋다」,
 * 「내용은 들어가는데 스타일이 반영이 안 된다」).
 *
 * 초안 스킬은 칸·지금 값·요청 글만 보고 써서 그 선생님이 늘 쓰는 기안 말투(개조식, 「~함」 끝맺음, 번호 체계, 분량)를 몰랐다.
 * 같은 양식, 또는 학기마다 복제된 같은 학교·같은 제목의 양식에 이 사용자가 낸 제출본만 읽는다(다른 사람 응답은 읽지 않는다:
 * 휴가 사유처럼 사적인 내용이 있다). 결재가 승인된 것을 먼저, 반려된 것은 빼고, 최근 순으로 몇 건만.
 * 모델에게는 말투·형식만 따르고 사실(날짜·기간·사유·이름)은 옮기지 말라고 함께 적는다.
 */
import { AltForm, AltSheetRow } from "../models/index.js";
import { replaceImages, replaceTags, trimRowEnd } from "../utils/htmlText.js";
import { submittedSheetRowFilter } from "../utils/sheetRowQuery.js";

export const EXAMPLE_LIMIT = 3;
const EXAMPLE_CHARS = 1500;
const COPY_FORMS = 20;
const SKIP_TYPES = new Set(["file", "signature", "drawing", "location", "content", "aiChat", "approval", "circulation", "userSelect"]);

const idText = (v) => String(v?._id ?? v ?? "");
const dataOf = (row) => (row?.data instanceof Map ? Object.fromEntries(row.data) : row?.data || {});

/** 응답 문서(HTML·마크다운)를 줄이 살아 있는 글로. 표 칸은 「 | 」로 잇는다. */
export const docText = (value) => {
  const rows = replaceImages(replaceTags(String(value || ""), "", /<img\b[^>]*>/gi), "")
    .replace(/<\/(?:p|div)>\s*(?=<\/t[dh]>)/gi, "")
    .replace(/<\/(?:p|div|li|h[1-6])>|<br\s*\/?>/gi, "\n")
    .replace(/<\/t[dh]>/gi, " | ")
    .replace(/<\/tr>/gi, "\n");
  return replaceTags(rows, "", /<[^>]+>/g)
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " "))
    .map((line) => trimRowEnd(line).trim())
    .filter(Boolean)
    .join("\n");
};

/** 칸 값 하나를 글로. 글이 아닌 값(숫자·선택)은 짧게. */
const valueText = (value, type) => {
  if (value == null || value === "") return "";
  if (type === "docResponse" || typeof value === "string") return docText(value);
  if (Array.isArray(value)) return value.map(String).join(", ");
  if (typeof value === "object") return "";
  return String(value);
};

/** 결재 상태: approved·rejected·""(결재 칸 없음·진행 중). */
const approvalOf = (row, form) => {
  const data = dataOf(row);
  const field = (form?.fields || []).find((f) => f.type === "approval");
  const value = field ? data[field._id] : null;
  return String(value?.overallStatus || value?.status || "");
};

/** 반려 뺌, 승인 먼저, 그다음 최근 제출. */
export const pickExampleRows = (rows, formsById, limit = EXAMPLE_LIMIT) =>
  rows
    .map((row) => ({ row, status: approvalOf(row, formsById.get(idText(row.form))) }))
    .filter((one) => one.status !== "rejected")
    .sort((a, b) =>
      (b.status === "approved") - (a.status === "approved") ||
      new Date(b.row._submittedAt || b.row.createdAt || 0) - new Date(a.row._submittedAt || a.row.createdAt || 0))
    .slice(0, limit)
    .map((one) => one.row);

/**
 * 응답 한 건을 지금 양식의 쓸 칸에 맞춰 글로 적는다. 복제 양식은 칸 id가 달라 이름으로 맞춘다.
 * @returns {string} 비면 ""
 */
export const exampleText = (row, form, writableFields) => {
  const data = dataOf(row);
  const byLabel = new Map((form?.fields || []).map((f) => [String(f.label || "").trim(), f]));
  const parts = [];
  for (const field of writableFields) {
    if (SKIP_TYPES.has(String(field.type))) continue;
    const own = (form?.fields || []).find((f) => f._id === String(field.fieldId)) || byLabel.get(String(field.label || "").trim());
    const text = own ? valueText(data[own._id], own.type) : "";
    if (text) parts.push(`[${field.label || "칸"}]\n${text}`);
  }
  const all = parts.join("\n\n");
  return all.length > EXAMPLE_CHARS ? `${all.slice(0, EXAMPLE_CHARS)}\n(이하 생략)` : all;
};

/**
 * 이 사용자가 같은 양식(복제본 포함)에 낸 응답 몇 건. DB 오류는 참고 없이 쓰게 []를 돌려준다. countOnly는 계획 카드의 건수용.
 * @returns {Promise<string[]>}
 */
export const loadOwnResponseExamples = async ({ academyId, user, formId, writableFields = [], countOnly = false, deps = {} }) => {
  const userId = user?._id;
  if (!formId || !userId || (!countOnly && !writableFields.length)) return [];
  try {
    const formModel = deps.AltForm || AltForm(academyId);
    const rowModel = deps.AltSheetRow || AltSheetRow(academyId);
    const form = await formModel.findById(formId).select("_id school title fields").lean();
    if (!form) return [];
    const copies = await formModel
      .find({ school: form.school, title: form.title, isActive: { $ne: false } })
      .select("_id fields")
      .limit(COPY_FORMS)
      .lean();
    const forms = [form, ...copies.filter((f) => idText(f) !== idText(form))];
    const formsById = new Map(forms.map((f) => [idText(f), f]));
    const rows = await rowModel
      .find({ form: { $in: forms.map((f) => f._id) }, _respondent: userId, ...submittedSheetRowFilter() })
      .sort({ _submittedAt: -1 })
      .limit(20)
      .lean();
    // 건수만 셀 때(계획 카드)는 이 양식의 칸 전부로 본다. 초안은 화면이 쓰라는 칸으로.
    const fields = countOnly ? (form.fields || []).map((f) => ({ fieldId: f._id, label: f.label, type: f.type })) : writableFields;
    return pickExampleRows(rows, formsById)
      .map((row) => exampleText(row, formsById.get(idText(row.form)), fields))
      .filter(Boolean);
  } catch {
    return [];
  }
};

/** 프롬프트에 넣을 절. 참고가 없으면 "". */
export const examplesSection = (examples) =>
  examples.length
    ? `## 내가 전에 낸 응답 (말투·형식 참고, ${examples.length}건)
- 끝맺음·개조식·번호 매기는 방식·분량·칸마다 쓰는 순서를 이 응답들처럼 맞추세요.
- 날짜·기간·대상·사유·이름·금액은 옮기지 마세요. 사실은 「응답자 요청」과 「첨부·참고 자료」에서만 씁니다.
${examples.map((text, i) => `### 응답 ${i + 1}\n${text}`).join("\n\n")}

`
    : "";
