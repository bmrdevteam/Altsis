/**
 * Teacher read gate for tools that schedule and event may also call.
 * Students stop here. The registry still masks and caps the payload.
 */

import { logger } from "../../../log/logger.js";
import { isSchoolManager } from "../../../utils/schoolManager.js";
import { resolveAlterContext } from "../../policy/access.js";

export const denyRead = (summary = "권한이 없습니다.") => ({
  summary,
  error: summary,
});

/** @returns {Promise<{ ok: true } | { ok: false, error: { summary: string, error: string } }>} */
export const gateTeacher = async (ctx) => {
  try {
    const resolved = await resolveAlterContext(ctx?.academyId, ctx?.user, ctx?.seasonId, {
      runner: "event",
      loaded: ctx || {},
    });
    const teacher = resolved?.role === "teacher" || ctx?.user?.auth === "owner";
    const manager = isSchoolManager(ctx?.user, ctx?.school?._id || ctx?.school);
    if (!teacher && !manager) return { ok: false, error: denyRead() };
    return { ok: true };
  } catch (err) {
    logger.error(`alter read tool denied: ${err.code || err.message}`);
    return { ok: false, error: denyRead() };
  }
};

/**
 * 학기에 등록되지 않은 구성원에게도 여는 읽기(core/withoutSeason.js). 그 턴의 입구와 도구 표는 공통 게이트가 이미 봤고,
 * 무엇이 보이는지는 도구가 보드·일정의 화면과 같은 규칙으로 정한다. 그 밖의 사람은 gateTeacher와 같다.
 */
export const gateMember = async (ctx) => (ctx?.place ? { ok: true } : gateTeacher(ctx));

/**
 * 본인 데이터만 읽는 도구. 교사는 gateTeacher와 같고, 학생은 학원이 학생 모드를 켠 대화에서만 통과한다.
 * 학생 모드 대화는 입구(resolveChatContext)가 학교·학기 권한까지 이미 확인했다.
 */
/** 학생 대화인지. 학생은 본인 데이터만 보고 학교 일정 같은 교사 범위는 받지 않는다. */
export const isStudentCtx = (ctx) => ctx?.registration?.role === "student" || ctx?.user?.auth === "student";

export const gateSelf = async (ctx) => {
  const student = isStudentCtx(ctx);
  if (!student) return gateMember(ctx);
  if (ctx?.mode && ctx.mode !== "chat") return { ok: false, error: denyRead() };
  if (ctx?.academy?.alterStudentModeEnabled !== true) return { ok: false, error: denyRead() };
  return { ok: true };
};
