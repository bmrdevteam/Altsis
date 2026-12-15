/**
 * 이번 학기 한 학년(·반) 학생 명단. "2학년 학생 전체를 대상으로"를 Alter가 수업이 없다고 못 하던 것(#1159 10R):
 * 학생은 학년·반으로 등록돼 있고 보드 관리 화면은 학생을 이름으로 골라 구성원으로 넣는다. 그 명단을 코드가
 * 학기 등록에서 바로 읽어, 모델이 이름을 옮겨 적지 않는다(courseRoster와 같은 꼴).
 * 학기 등록의 학년·반은 "2"·"2학년"·"1반"처럼 섞여 있어 숫자로 맞춘다(#1093).
 */

import { Registration } from "../../../models/index.js";
import { ROSTER_LIMIT } from "./courseRoster.js";

/** "2학년"·"2"·" 2 " → "2". 숫자가 없으면 글자 그대로(공백 뺌). */
export const gradeKey = (value) => {
  const text = String(value ?? "").replace(/\s+/g, "");
  const digits = text.match(/\d+/);
  return digits ? String(Number(digits[0])) : text;
};

/** "2"·"2학년"·"2학년 1반"·"2-1" → { grade: "2", classroom: "1" }. 첫 숫자가 학년, 둘째가 반. */
export const splitGradeGroup = (value) => {
  const [grade = "", classroom = ""] = String(value ?? "").match(/\d+/g) || [];
  return { grade: grade && String(Number(grade)), classroom: classroom && String(Number(classroom)) };
};

/** 학년·반을 카드 문구로("2학년", "2학년 1반"). */
export const gradeGroupLabel = (grade, classroom) =>
  [grade ? `${gradeKey(grade)}학년` : "", classroom ? `${gradeKey(classroom)}반` : ""].filter(Boolean).join(" ");

/** 등록 한 줄이 학년·반에 맞는가. 반이 없으면 학년만 본다. */
export const inGradeGroup = (row, grade, classroom) =>
  gradeKey(row?.grade) === gradeKey(grade) && (!classroom || gradeKey(row?.group) === gradeKey(classroom));

/**
 * @returns {Promise<{ rows?: object[], more?: boolean, label?: string, error?: string }>}
 *   rows는 findRecipient의 match와 같은 꼴(user, userId, userName, role, grade).
 */
export const loadGradeRoster = async (ctx, said) => {
  const { grade, classroom } = splitGradeGroup(said);
  const seasonId = ctx.seasonId || ctx.season?._id;
  const label = gradeGroupLabel(grade, classroom);
  if (!ctx.academyId || !seasonId) return { error: "이번 학기를 찾지 못했습니다." };
  if (!grade) return { error: "학년이 필요합니다(예: 2학년)." };
  const regs = await Registration(ctx.academyId)
    .find({ season: seasonId, role: "student" })
    .select("user userId userName role grade group")
    .sort({ userName: 1, _id: 1 })
    .lean();
  const rows = (regs || []).filter((row) => inGradeGroup(row, grade, classroom));
  if (!rows.length) return { error: `이번 학기 ${label} 학생이 없습니다. 학년·반을 확인해 달라고 하세요.` };
  return { rows: rows.slice(0, ROSTER_LIMIT), more: rows.length > ROSTER_LIMIT, label };
};
