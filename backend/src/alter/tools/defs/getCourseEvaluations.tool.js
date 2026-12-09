/**
 * 내가 멘토인 수업의 평가 입력 현황. 범위와 항목은 lib/courseEvaluations.js가 정한다.
 * 학생 이름과 평가 글이 나가므로 사람이 보는 채팅에서만 쓴다.
 */

import { z } from "zod";
import { logger } from "../../../log/logger.js";
import { defineTool } from "../defineTool.js";
import { loadCourseEvaluations } from "../lib/courseEvaluations.js";
import { gateTeacher } from "../lib/readGate.js";

/** 예약·이벤트 도구 목록에서도 뺀다. runAlterAgent의 chatOnly 거르기와 겹쳐 둔다. */
const chatTools = (deps = {}) => deps.includeScheduleTool !== false && !deps.includeTriggerTool;

const empty = (summary) => ({ summary, courses: [], students: [] });

export default defineTool({
  name: "get_course_evaluations",
  label: "평가 현황",
  description:
    "내가 멘토인 수업의 평가 입력 현황(항목별 입력 수, 학생별 빈 항목). 수업이 하나로 정해지고 includeText면 평가 글 일부. 이번 학기만.",
  input: z
    .object({
      course: z.string().max(80).optional().describe("수업 이름 일부"),
      student: z.string().max(30).optional().describe("학생 이름 일부"),
      includeText: z.boolean().optional().describe("평가 글이 필요할 때만 true"),
    })
    .strict(),
  permission: { roles: ["teacher"], access: "self" },
  readOnly: true,
  chatOnly: true,
  include: chatTools,
  untrustedOutput: true,
  promptHints: [
    "평가 입력 현황·빈 평가는 get_course_evaluations입니다. 평가 글은 사용자가 내용을 물을 때만 includeText로 보고, 결과에 없는 평가는 만들지 마세요.",
  ],
  async handler(ctx, rawArgs = {}) {
    const gate = await gateTeacher(ctx);
    if (!gate.ok) return { ...gate.error, courses: [], students: [] };
    const schoolId = ctx.school?._id;
    const seasonId = String(ctx.seasonId || ctx.season?._id || "");
    const userId = ctx.user?._id;
    if (!ctx.academyId || !schoolId || !seasonId || !userId) return empty("멘토인 수업 없음");
    try {
      const load = ctx.loadCourseEvaluations || loadCourseEvaluations;
      const found = await load({
        academyId: ctx.academyId,
        schoolId,
        seasonId,
        userId,
        course: rawArgs.course || "",
        student: rawArgs.student || "",
        includeText: rawArgs.includeText === true,
      });
      if (!found?.courses?.length) {
        return empty(found?.courseQuery ? "그 이름의 멘토 수업이 없습니다." : "멘토인 수업 없음");
      }
      const cut = found.partial === true ? { truncated: true } : {};
      if (!found.detail) {
        const shown =
          found.courses.length < (found.totalCourses || 0)
            ? `멘토 수업 ${found.totalCourses}개 중 ${found.courses.length}개`
            : `멘토 수업 ${found.courses.length}개${found.partial ? "(이상)" : ""}`;
        const ignored = rawArgs.student || rawArgs.includeText ? " 학생 이름과 평가 글은 수업을 하나로 정해야 봅니다." : "";
        return {
          summary: `${shown}. 수업을 하나 고르면 학생별로 봅니다.${ignored}`,
          ...cut,
          courses: found.courses,
        };
      }
      if (found.studentQuery && !found.matchedStudents) {
        return { ...empty("그 이름의 수강생이 없습니다."), courses: found.courses };
      }
      const who = found.studentQuery
        ? `수강생 ${found.enrolled}명 중 이름이 맞는 학생 ${found.matchedStudents}명`
        : `수강생 ${found.enrolled}명`;
      const read = found.courses[0].counted;
      const listed = read
        ? `(앞 ${read}명만 셈)`
        : found.students.length < found.matchedStudents
          ? `(목록은 ${found.students.length}명만)`
          : "";
      return {
        summary: `${found.courses[0].classTitle}: ${who}, 빈 평가가 있는 학생 ${found.missingCount}명${listed}`,
        ...cut,
        courses: found.courses,
        students: found.students,
      };
    } catch (err) {
      logger.error(`alter get_course_evaluations: ${err.message}`);
      return { ...empty("평가 현황을 불러오지 못했습니다."), error: "평가 현황을 불러오지 못했습니다." };
    }
  },
});
