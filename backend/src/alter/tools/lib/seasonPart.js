/**
 * 학기 권한(수업 개설·수강신청·평가)을 말하면서 학년이나 사람을 함께 말했는가. 학기 등록과 대조한다(낱말 목록 없음).
 *
 * newtools admin-tools r1(2026-12-17): 「이번 학기 수강신청은 1학년만 할 수 있게 해 줘」가 find_settings의 학기 기본값
 * (교사·학생 전원) 쪽으로 가서 「교사·학생 중 누구의 수강신청 권한인가요?」를 물었다. 1학년이면 학생이고,
 * 학년·사람만 따로 여는 일은 기본값이 아니라 권한 예외(manage_permission_exceptions)다.
 */
import { gradeGroupLabel } from "./gradeRoster.js";
import { loadSeasonRegistrations } from "./seasonSetup.js";

const squash = (value) => String(value ?? "").replace(/\s+/g, "").toLowerCase();
const NAME_MIN = 2;

/** @returns {{ grades: string[], people: string[] }} 말에 든 이 학기 학년 이름(「1학년」)과 등록된 사람 이름. */
export const namedSeasonPart = (registrations = [], message = "") => {
  const text = squash(message);
  if (!text) return { grades: [], people: [] };
  const grades = [...new Set(registrations.filter((row) => row?.role === "student" && row.grade).map((row) => gradeGroupLabel(row.grade)))].filter(
    (label) => label && text.includes(squash(label))
  );
  const people = [...new Set(registrations.map((row) => String(row?.userName ?? "").trim()))].filter(
    (name) => name.length >= NAME_MIN && text.includes(squash(name))
  );
  return { grades, people };
};

/** 학년·사람을 말했으면 권한 예외로 가라는 한 줄. 말하지 않았거나 읽지 못하면 "". */
export const seasonPartLine = async (ctx, seasonId, message) => {
  if (!seasonId) return "";
  let registrations;
  try {
    registrations = await loadSeasonRegistrations(ctx, seasonId);
  } catch {
    return "";
  }
  const { grades, people } = namedSeasonPart(registrations || [], message);
  const named = [...grades, ...people];
  if (!named.length) return "";
  return `말에 이 학기의 ${named.map((one) => `「${one}」`).join(", ")}이(가) 있습니다. 학년·사람만 따로 열거나 닫는 일은 학기 전체 기본값(change_setting)이 아니라 권한 예외 manage_permission_exceptions(grades·people, 「…만」이면 only)로 합니다. 그 도구가 목록에 없으면 open_work로 adminSetup 갈래를 엽니다.`;
};

const EXCEPTION_TOOL = "manage_permission_exceptions";
const EXCEPTION_FAMILY = "adminSetup";

/**
 * 권한 예외 도구를 이번 턴에 부를 수 있게 한다. 없으면 open_work 왕복 없이 그 갈래를 연다(turnFacts.openWork).
 * admin-tools r2(2026-12-17): find_settings → open_work → manage_permission_exceptions 세 단계(7.59 Alt).
 * @returns {Promise<string>} 열었거나 이미 있으면 바로 부르라는 한 줄, 열 수 없으면 "".
 */
export const readyExceptionTool = async (ctx) => {
  const facts = ctx?.turnFacts;
  if (!facts?.hasTool) return "";
  if (!facts.hasTool(EXCEPTION_TOOL) && typeof facts.openWork === "function") {
    try {
      await facts.openWork(ctx, EXCEPTION_FAMILY);
    } catch {
      return "";
    }
  }
  return facts.hasTool(EXCEPTION_TOOL) ? "manage_permission_exceptions는 이번 턴에 이미 부를 수 있습니다. open_work 없이 바로 부르세요." : "";
};
