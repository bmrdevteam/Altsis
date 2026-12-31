/**
 * 기록 항목 하나의 학생별 기록 수(#1484).
 *
 * get_student_records는 학생 한 명씩만 읽는다. 「이 기록 양식에 몇 건, 학생별로」를 물으면 모델이 한 학생만 읽고
 * 나머지를 0건으로 짐작했다(같은 데이터를 두 대화가 2건·3건으로, 홍길동01을 넣고 빼고 다르게 답함).
 * 수는 모델이 세지 않고 여기서 센다: 이번 학기 이 학교 학생 중 이 항목을 볼 수 있는 학생 전부를 화면과 같은 판정
 * (canReadArchiveItem)으로 고르고, 학생마다 여러 줄 기록이면 값이 든 줄 수, 한 줄 기록이면 값이 든 칸이 있는지만 본다.
 * 내용은 싣지 않는다(내용은 학생 한 명씩 get_student_records로).
 */

import { quoteWith } from "../../core/particle.js";
import { canReadArchiveItem, isPiiArchiveLabel } from "../../../services/alterSearchCatalog.js";
import { isKeptFromAi, keptFromAiText } from "../../../utils/archiveKeptFromAi.js";
import { withoutRowIds } from "../../../services/archiveMerge.js";
import { nameHas } from "../../core/nameFilter.js";
import { count, withMustSay } from "../../core/counts.js";
import { countInPeriod, parsePeriod, periodText } from "./recordPeriod.js";

const STUDENT_SCAN = 3000;
const LIST_MAX = 60;
const idText = (value) => String(value?._id ?? value ?? "");
const filled = (value) => {
  const text = value == null ? "" : typeof value === "object" ? JSON.stringify(value) : String(value);
  return !["", "{}", "[]"].includes(text.trim());
};

/** 한 학생 값 → 기록 수. 여러 줄이면 값이 하나라도 든 줄 수, 한 줄이면 값이 든 칸이 있으면 1. */
export const recordCount = (item, value) => filledRows(item, value).length;

/** 값이 든 줄들. 한 줄 기록은 값이 든 칸이 있으면 그 한 줄. */
export const filledRows = (item, value) => {
  const array = String(item?.dataType || "array") === "array";
  if (array) return (Array.isArray(value) ? value : []).filter((row) => row && typeof row === "object" && Object.values(row).some(filled));
  return value && typeof value === "object" && !Array.isArray(value) && Object.values(value).some(filled) ? [value] : [];
};

/** 학년·반 조건. 「2학년」과 「2」, 「1반」과 「1」을 같게 본다(숫자가 있으면 숫자로). */
const sameClass = (said, value) => {
  const a = String(said || "").trim();
  if (!a) return true;
  const b = String(value || "").trim();
  const digits = (text) => text.replace(/\D/g, "");
  return digits(a) && digits(b) ? digits(a) === digits(b) : a === b;
};
export const inClass = (reg, { grade, group } = {}) => sameClass(grade, reg.grade) && sameClass(group, reg.group);

/** 학생 한 명의 줄 → 셀 수. 기간이 있으면 기간 안 줄만 세고 날짜 못 읽은 줄을 따로 센다. */
export const studentCount = (item, value, period) => {
  const rows = filledRows(item, value);
  if (!period) return { count: rows.length, undated: 0 };
  const { inside, undated } = countInPeriod(rows, period);
  return { count: inside, undated };
};

/** 말한 이름에 맞는 기록 항목 하나(개인정보 항목 제외). */
export const pickRecordItem = (items = [], said = "") => {
  const list = items.filter((row) => row?.label && !isPiiArchiveLabel(row.label));
  const text = String(said || "").trim();
  const exact = list.filter((row) => row.label.replace(/\s+/g, "") === text.replace(/\s+/g, ""));
  if (exact.length === 1) return { item: exact[0] };
  const hits = list.filter((row) => nameHas(row.label, text));
  if (hits.length === 1) return { item: hits[0] };
  return hits.length ? { ambiguous: hits.map((row) => row.label) } : { none: list.map((row) => row.label) };
};

const withUnit = (value, unit) => {
  const text = String(value || "").trim();
  return /^\d+$/.test(text) ? `${text}${unit}` : text;
};
/** 「2」「1」 → 「2학년 1반」. 이미 말이 붙어 있으면 그대로. */
export const classOf = ({ grade, group } = {}) => [withUnit(grade, "학년"), withUnit(group, "반")].filter(Boolean).join(" ");
const missingLine = (one) => {
  const where = [classOf(one), one.homeroom ? `담임 ${one.homeroom}` : ""].filter(Boolean).join(", ");
  const undated = one.undated ? `${where ? ", " : ""}날짜 못 읽은 줄 ${one.undated}개` : "";
  return `${one.name}${where || undated ? `(${where}${undated})` : ""}`;
};

/**
 * 학생별 기록 수 → 도구 결과. 수와 이름은 코드가 적고 모델은 옮기기만 한다.
 * 기록이 없는 학생도 이름·학년·반·담임을 코드가 적는다(#1735: 모델이 학생마다 기록을 읽다 단계 한도에 걸림).
 * @param {{ item: object, students: Array<{ name: string, grade?: string, group?: string, homeroom?: string, count: number, undated?: number }>, scanned: number, scope?: string, period?: { from: string, to: string } }} args
 */
export const recordCountResult = ({ item, students = [], scanned = 0, scope = "", period = null }) => {
  const array = String(item?.dataType || "array") === "array";
  const withRows = students.filter((one) => one.count > 0);
  const missing = students.filter((one) => !(one.count > 0));
  const total = withRows.reduce((sum, one) => sum + one.count, 0);
  const undated = students.reduce((sum, one) => sum + (one.undated || 0), 0);
  const unit = array ? "줄" : "건";
  const who = `볼 수 있는 ${scope ? `${scope} ` : ""}학생`;
  const label = `「${item.label}」${period ? `(${periodText(period)})` : ""}`;
  const list = withRows.slice(0, LIST_MAX).map((one) => `${one.name} ${one.count}${unit}`);
  const more = withRows.length > LIST_MAX ? ` 외 ${withRows.length - LIST_MAX}명` : "";
  const noneList = missing.slice(0, LIST_MAX).map(missingLine);
  const noneMore = missing.length > LIST_MAX ? ` 외 ${missing.length - LIST_MAX}명` : "";
  const lines = [
    withRows.length
      ? `${label} 기록이 있는 학생 ${withRows.length}명, 모두 ${total}${unit}: ${list.join(", ")}${more}.`
      : `${label} 기록이 있는 학생이 없습니다.`,
    missing.length && withRows.length ? `기록이 없는 학생 ${missing.length}명: ${noneList.join(", ")}${noneMore}.` : "",
    !withRows.length && missing.length ? `${who} ${missing.length}명: ${noneList.join(", ")}${noneMore}.` : "",
    period && undated ? `날짜를 읽지 못한 줄 ${undated}개는 기간 안으로 세지 않았습니다(값 맨 앞에 날짜가 있는 칸만 읽음).` : "",
    `${who} ${scanned}명 모두를 코드가 센 수입니다. 학생마다 다시 읽지 마세요.`,
  ];
  return {
    summary: lines.filter(Boolean).join(" "),
    // 기록이 있는·없는 학생 수와 줄 수 합(학생별 수에서 코드가 셈)이 답이 지킬 수다(core/counts).
    ...withMustSay([
      count({ what: `${label} 기록이 있는 학생`, n: withRows.length, of: { what: who, n: scanned } }),
      ...(missing.length ? [count({ what: `${label} 기록이 없는 학생`, n: missing.length, of: { what: who, n: scanned } })] : []),
      ...(withRows.length ? [count({ what: `${label} 기록`, unit, parts: withRows.slice(0, LIST_MAX).map((one) => ({ label: one.name, n: one.count })), n: total, ...(withRows.length > LIST_MAX ? { overlap: `앞 ${LIST_MAX}명만 적음` } : {}) })] : []),
    ]),
    items: withRows.slice(0, LIST_MAX).map((one) => ({ student: one.name, ...(one.grade ? { grade: one.grade } : {}), ...(one.group ? { group: one.group } : {}), [array ? "rows" : "filled"]: one.count })),
    missing: missing.slice(0, LIST_MAX).map((one) => ({ student: one.name, ...(one.grade ? { grade: one.grade } : {}), ...(one.group ? { group: one.group } : {}), ...(one.homeroom ? { homeroom: one.homeroom } : {}), ...(one.undated ? { undatedRows: one.undated } : {}) })),
    ...(withRows.length > LIST_MAX || missing.length > LIST_MAX ? { truncated: true } : {}),
  };
};

/** DB에서 그 항목의 학생별 기록 수를 센다. 기록은 암호화돼 있어 lean 없이 읽는다. */
export const loadItemRecordCounts = async ({ academyId, schoolId, seasonId, user, registration, item: said, grade = "", group = "", period: saidPeriod = "" }) => {
  const period = parsePeriod(saidPeriod);
  if (period?.error) return { error: period.error };
  const { Archive, Registration, School, Season } = await import("../../../models/index.js");
  const season = await Season(academyId).findById(seasonId).select("school").lean();
  if (!season || idText(season.school) !== idText(schoolId)) return { error: "이번 학기 이 학교의 학생 기록을 찾지 못했습니다." };
  const school = await School(academyId).findById(schoolId).select("formArchive").lean();
  const picked = pickRecordItem(school?.formArchive || [], said);
  if (picked.ambiguous) return { error: `이름이 맞는 기록 항목이 여럿입니다: ${picked.ambiguous.join(", ")}. 어느 항목인지 정해 다시 부르세요.` };
  if (!picked.item) return { error: `「${said}」 이름의 기록 항목이 없습니다. 지금 항목: ${(picked.none || []).join(", ") || "없음"}.` };
  const { item } = picked;
  if (isKeptFromAi(item)) return { error: keptFromAiText(item.label) };
  const regs = await Registration(academyId)
    .find({ season: seasonId, school: schoolId, role: "student" })
    .select("user userName grade group teacher teacherName subTeacher")
    .sort({ userName: 1, _id: 1 })
    .limit(STUDENT_SCAN)
    .lean();
  const schoolRef = { _id: schoolId };
  const scope = classOf({ grade, group });
  const inScope = regs.filter((reg) => inClass(reg, { grade, group }));
  if (!inScope.length) return { error: `이번 학기 이 학교에 ${scope} 학생이 없습니다.` };
  const readable = inScope.filter((reg) => canReadArchiveItem(item, user, registration, reg, schoolRef));
  if (!readable.length) return { error: `${quoteWith(item.label, "을/를")} 볼 수 있는 학생이 없습니다. 볼 권한은 학교 관리자가 기록 양식 항목의 권한에서 정합니다.` };
  const docs = await Archive(academyId).find({ school: schoolId, user: { $in: readable.map((reg) => reg.user) } });
  const byUser = new Map(docs.map((doc) => [idText(doc.user), withoutRowIds(doc.data?.[item.label])]));
  const students = readable.map((reg) => ({ name: reg.userName, grade: reg.grade, group: reg.group, homeroom: reg.teacherName || "", ...studentCount(item, byUser.get(idText(reg.user)), period) }));
  return { item, students, scanned: readable.length, scope, ...(period ? { period } : {}) };
};
