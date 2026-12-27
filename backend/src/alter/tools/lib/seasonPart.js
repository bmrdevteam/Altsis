/**
 * 학기 권한(수업 개설·수강신청·평가)을 말하면서 학년이나 사람을 함께 말했는가. 학기 등록과 대조한다(낱말 목록 없음).
 *
 * newtools admin-tools r1(2026-12-17): 「이번 학기 수강신청은 1학년만 할 수 있게 해 줘」가 find_settings의 학기 기본값
 * (교사·학생 전원) 쪽으로 가서 「교사·학생 중 누구의 수강신청 권한인가요?」를 물었다. 1학년이면 학생이고,
 * 학년·사람만 따로 여는 일은 기본값이 아니라 권한 예외(manage_permission_exceptions)다.
 */
import { gradeGroupLabel } from "./gradeRoster.js";
import { loadSeasonRegistrations } from "./seasonSetup.js";
import { matchSettings } from "./settingsCatalog.js";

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
export const readyExceptionTool = async (ctx) =>
  (await readyTool(ctx, EXCEPTION_TOOL, EXCEPTION_FAMILY)) ? "manage_permission_exceptions는 이번 턴에 이미 부를 수 있습니다. open_work 없이 바로 부르세요." : "";

/** 도구 하나를 이번 턴에 부를 수 있게 한다(위와 같은 길). 이 사람이 쓸 수 없는 도구면 false. */
export const readyTool = async (ctx, name, family) => {
  const facts = ctx?.turnFacts;
  if (!facts?.hasTool) return false;
  if (!facts.hasTool(name)) {
    try {
      // 도구 하나만 열 수 있으면 그렇게 한다(갈래 전체 스키마를 싣지 않게). 아니면 갈래를 연다.
      if (typeof facts.openTool === "function") await facts.openTool(ctx, name);
      else if (typeof facts.openWork === "function") await facts.openWork(ctx, family);
    } catch {
      return false;
    }
  }
  return Boolean(facts.hasTool(name));
};

// 학기 권한 설정 id(settingsCatalog seasonPermissionSetting): season.<종류>.<역할>.
const SEASON_ROLE_ID = /^season\.(\w+)\.(?:teacher|student)$/;

/**
 * find_settings의 턴 앞 미리 읽기(defineTool preread). 학기 권한 하나를 말하면서 이 학기 학년·사람을 함께 말했으면
 * 권한 예외 도구를 이 턴에 열어 두고, 설정 찾기 없이 그 도구를 바로 부르게 한다. 학기 권한을 말하지 않았으면 읽지 않는다.
 * admin-tools r6(2026-12-17): 「이번 학기 수강신청은 1학년만 할 수 있게 해 줘」가 find_settings → manage_permission_exceptions
 * 두 단계(5.85 Alt, 상한 4)였다. 같은 판단(seasonPartLine)을 find_settings 결과가 아니라 턴 앞에서 한다.
 */
export const seasonPartPreread = async (ctx, message) => {
  const seasonId = String(ctx?.seasonId || ctx?.season?._id || "");
  // 가장 잘 맞는 설정이 학기 권한일 때만(역할 말 「학생」은 세 권한 모두에 맞으므로 이름이 맞은 것이 위로 온다).
  const kind = SEASON_ROLE_ID.exec(matchSettings(message)[0]?.id || "")?.[1];
  if (!seasonId || !kind) return "";
  const partLine = await seasonPartLine(ctx, seasonId, message);
  if (!partLine) return "";
  const readyLine = await readyExceptionTool(ctx);
  if (!readyLine) return "";
  return `${partLine}\n${readyLine} find_settings로 다시 찾지 않아도 됩니다(permission ${kind}).`;
};
