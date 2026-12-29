/**
 * 요청에 지금 학교가 아닌 다른 학교 이름이 나오면 턴 앞 사실로 범위를 밝힌다(#1381).
 *
 * 「Alt 학교 학생 명단 보여 줘」에 지금 학교(시험용 햇살중학교) 명단을 아무 말 없이 답했다. Alter 도구는 늘 지금 학교만 읽으므로
 * 다른 학교 이름을 말하면 그 학교 자료로 바꿔 읽을 수 없다. 학원의 학교 목록에서 이름이나 학교 ID가 요청에 나오는지 코드가 보고,
 * 이 계정이 그 학교에 등록돼 있으면 학교를 바꿔 다시 물으라고, 아니면 볼 수 없다고 답하게 한다. 지금 학교 자료로 대신 답하지 않는다.
 */

import { quoteWith } from "../../core/particle.js";

const quote = (name) => `「${name}」`;
// 학교 목록을 읽을지 거르는 낱말(턴마다 DB를 읽지 않게). 정규식 대신 낱말 목록(#870 래칫).
const SCHOOL_WORDS = ["학교", "school", "중학", "고등", "초등", "고교"];

/** 학교 목록 중 요청에 이름·학교 ID가 나오는 다른 학교 하나(가장 긴 이름). 지금 학교 이름 안의 글자는 세지 않는다. */
export const otherSchoolIn = (message, schools = [], currentId = "") => {
  const current = schools.find((one) => String(one?._id) === String(currentId));
  let text = String(message || "").toLowerCase();
  for (const word of [current?.schoolName, current?.schoolId]) {
    const name = String(word || "").trim().toLowerCase();
    if (name) text = text.split(name).join(" ");
  }
  const hits = schools
    .filter((one) => String(one?._id) !== String(currentId))
    .filter((one) => {
      const name = String(one?.schoolName || "").trim().toLowerCase();
      const id = String(one?.schoolId || "").trim().toLowerCase();
      return (name.length >= 2 && text.includes(name)) || (id.length >= 3 && text.includes(id));
    });
  return hits.sort((a, b) => String(b.schoolName || "").length - String(a.schoolName || "").length)[0] || null;
};

/** 다른 학교가 나오면 범위를 밝히는 한 덩어리. */
export const otherSchoolNote = ({ other, currentName = "", registered = false }) => {
  if (!other) return "";
  const raw = String(other.schoolName || other.schoolId || "").trim();
  const name = quote(raw);
  const here = currentName ? `지금 대화는 ${quote(currentName)} 기준이라 ` : "";
  const rule = `${name} 자료를 지금 학교 자료로 대신 답하지 말고, 읽지 않은 ${name} 자료를 확인했다고도 말하지 마세요.`;
  const next = registered
    ? `이 계정은 그 학교에도 등록돼 있습니다. 그 학교 자료가 필요하면 화면 위에서 학교를 ${quoteWith(raw, "으로/로")} 바꾼 뒤 다시 물어 달라고 안내하세요.`
    : `이 계정은 그 학교에 등록돼 있지 않아 그 학교 자료를 볼 수 없습니다. 첫 문장에서 그렇게 답하세요.`;
  return `요청에 다른 학교 ${quoteWith(raw, "이/가")} 나옵니다. ${here}Alter 도구는 이 학교 자료만 읽습니다. ${rule} ${next}`;
};

/** 학원의 학교 목록을 읽어 다른 학교가 나오는지 본다. 학교가 하나뿐이거나 읽지 못하면 "". */
export const loadOtherSchoolNote = async (ctx, message) => {
  const currentId = String(ctx?.school?._id || "");
  const text = String(message || "").toLowerCase();
  if (!currentId || !ctx?.academyId || !SCHOOL_WORDS.some((word) => text.includes(word))) return "";
  try {
    const schools = ctx.deps?.loadAcademySchools
      ? await ctx.deps.loadAcademySchools()
      : await (await import("../../../models/index.js")).School(ctx.academyId).find({}).select("schoolName schoolId").lean();
    if (!Array.isArray(schools) || schools.length < 2) return "";
    const other = otherSchoolIn(message, schools, currentId);
    if (!other) return "";
    const registered = (ctx.user?.schools || []).some((row) => String(row?.school) === String(other._id));
    return otherSchoolNote({ other, currentName: String(ctx.school?.schoolName || "").trim(), registered });
  } catch {
    return "";
  }
};
