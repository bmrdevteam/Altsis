/**
 * 학교 「AI」 탭·라이브러리 도구(manage_school_ai, manage_ai_library)가 같이 쓰는 학교 찾기와 권한 판정.
 * 라우트 미들웨어(isAdManager + requireSchoolManagerParam + requireAcademyAlter)를
 * hasAnySchoolManagerRole·isSchoolManager·academyAlterOn으로 카드 전과 저장 전에 다시 본다.
 */
import { hasAnySchoolManagerRole, isSchoolManager } from "../../../utils/schoolManager.js";

/** requireAcademyAlter와 같은 판정: 학원 Alter가 켜져 있어야 한다. */
export const academyAlterOn = async (ctx) => {
  if (ctx.deps?.academyAlterOn) return ctx.deps.academyAlterOn(ctx);
  const { isAcademyAlterEnabled } = await import("../../../services/entitlement.js");
  if (ctx.academy) return isAcademyAlterEnabled(ctx.academy);
  if (!ctx.academyId) return false;
  const { Academy } = await import("../../../models/index.js");
  const academy = await Academy.findOne({ academyId: ctx.academyId }).lean();
  return Boolean(academy) && isAcademyAlterEnabled(academy);
};

/** 지금 학교(이름과 AI 설정). */
export const loadAiSchool = async (ctx) => {
  if (ctx.deps?.loadSchool) return ctx.deps.loadSchool(ctx);
  const schoolId = ctx.school?._id || ctx.season?.school;
  if (!ctx.academyId || !schoolId) return null;
  const { School } = await import("../../../models/index.js");
  return School(ctx.academyId).findById(schoolId).select("schoolName aiConfig").lean();
};

/**
 * 학교를 찾고 관리자·학원 Alter를 본다. 막히면 { error }.
 * @param {{ notManager: string, alterOff: string }} words 도구마다 다른 거절 문장
 */
export const schoolAiGate = async (ctx, words) => {
  const school = await loadAiSchool(ctx);
  if (!school) return { error: "학교를 찾지 못했습니다. 학교를 고른 화면에서 다시 요청해 달라고 하세요." };
  if (!hasAnySchoolManagerRole(ctx.user) || !isSchoolManager(ctx.user, school._id)) return { error: words.notManager };
  if (!(await academyAlterOn(ctx))) return { error: words.alterOff };
  return { school };
};
