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
import { nameHas } from "../../core/nameFilter.js";
import { count, withMustSay } from "../../core/counts.js";

const STUDENT_SCAN = 3000;
const LIST_MAX = 60;
const idText = (value) => String(value?._id ?? value ?? "");
const filled = (value) => {
  const text = value == null ? "" : typeof value === "object" ? JSON.stringify(value) : String(value);
  return !["", "{}", "[]"].includes(text.trim());
};

/** 한 학생 값 → 기록 수. 여러 줄이면 값이 하나라도 든 줄 수, 한 줄이면 값이 든 칸이 있으면 1. */
export const recordCount = (item, value) => {
  const array = String(item?.dataType || "array") === "array";
  if (array) return (Array.isArray(value) ? value : []).filter((row) => row && typeof row === "object" && Object.values(row).some(filled)).length;
  return value && typeof value === "object" && !Array.isArray(value) && Object.values(value).some(filled) ? 1 : 0;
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

/**
 * 학생별 기록 수 → 도구 결과. 수와 이름은 코드가 적고 모델은 옮기기만 한다.
 * @param {{ item: object, students: Array<{ name: string, grade?: string, group?: string, count: number }>, scanned: number }} args
 */
export const recordCountResult = ({ item, students = [], scanned = 0 }) => {
  const array = String(item?.dataType || "array") === "array";
  const withRows = students.filter((one) => one.count > 0);
  const total = withRows.reduce((sum, one) => sum + one.count, 0);
  const unit = array ? "줄" : "건";
  const list = withRows.slice(0, LIST_MAX).map((one) => `${one.name} ${one.count}${unit}`);
  const more = withRows.length > LIST_MAX ? ` 외 ${withRows.length - LIST_MAX}명` : "";
  const summary = withRows.length
    ? `「${item.label}」(${array ? "여러 줄 기록" : "한 줄 기록"}) 기록이 있는 학생 ${withRows.length}명, 모두 ${total}${unit}: ${list.join(", ")}${more}. 볼 수 있는 학생 ${scanned}명 모두를 센 수이며, 여기 없는 학생은 기록이 없습니다.`
    : `「${item.label}」 기록이 있는 학생이 없습니다(볼 수 있는 학생 ${scanned}명 모두 셈).`;
  return {
    summary,
    // 기록이 있는 학생 수와 줄 수 합(학생별 수에서 코드가 셈)이 답이 지킬 수다(core/counts).
    ...withMustSay([
      count({ what: `「${item.label}」 기록이 있는 학생`, n: withRows.length, of: { what: "볼 수 있는 학생", n: scanned } }),
      ...(withRows.length ? [count({ what: `「${item.label}」 기록`, unit, parts: withRows.slice(0, LIST_MAX).map((one) => ({ label: one.name, n: one.count })), n: total, ...(withRows.length > LIST_MAX ? { overlap: `앞 ${LIST_MAX}명만 적음` } : {}) })] : []),
    ]),
    items: withRows.slice(0, LIST_MAX).map((one) => ({ student: one.name, ...(one.grade ? { grade: one.grade } : {}), ...(one.group ? { group: one.group } : {}), [array ? "rows" : "filled"]: one.count })),
    ...(withRows.length > LIST_MAX ? { truncated: true } : {}),
  };
};

/** DB에서 그 항목의 학생별 기록 수를 센다. 기록은 암호화돼 있어 lean 없이 읽는다. */
export const loadItemRecordCounts = async ({ academyId, schoolId, seasonId, user, registration, item: said }) => {
  const { Archive, Registration, School, Season } = await import("../../../models/index.js");
  const season = await Season(academyId).findById(seasonId).select("school").lean();
  if (!season || idText(season.school) !== idText(schoolId)) return { error: "이번 학기 이 학교의 학생 기록을 찾지 못했습니다." };
  const school = await School(academyId).findById(schoolId).select("formArchive").lean();
  const picked = pickRecordItem(school?.formArchive || [], said);
  if (picked.ambiguous) return { error: `이름이 맞는 기록 항목이 여럿입니다: ${picked.ambiguous.join(", ")}. 어느 항목인지 정해 다시 부르세요.` };
  if (!picked.item) return { error: `「${said}」 이름의 기록 항목이 없습니다. 지금 항목: ${(picked.none || []).join(", ") || "없음"}.` };
  const { item } = picked;
  const regs = await Registration(academyId)
    .find({ season: seasonId, school: schoolId, role: "student" })
    .select("user userName grade group teacher subTeacher")
    .sort({ userName: 1, _id: 1 })
    .limit(STUDENT_SCAN)
    .lean();
  const schoolRef = { _id: schoolId };
  const readable = regs.filter((reg) => canReadArchiveItem(item, user, registration, reg, schoolRef));
  if (!readable.length) return { error: `${quoteWith(item.label, "을/를")} 볼 수 있는 학생이 없습니다. 볼 권한은 학교 관리자가 기록 양식 항목의 권한에서 정합니다.` };
  const docs = await Archive(academyId).find({ school: schoolId, user: { $in: readable.map((reg) => reg.user) } });
  const byUser = new Map(docs.map((doc) => [idText(doc.user), doc.data?.[item.label]]));
  const students = readable.map((reg) => ({ name: reg.userName, grade: reg.grade, group: reg.group, count: recordCount(item, byUser.get(idText(reg.user))) }));
  return { item, students, scanned: readable.length };
};
