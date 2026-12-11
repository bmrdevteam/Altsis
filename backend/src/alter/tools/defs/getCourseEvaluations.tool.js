/**
 * 내가 멘토인 수업의 평가 입력 현황. 범위와 항목은 lib/courseEvaluations.js가 정한다.
 * 학생 정보가 나가므로 채팅과 본인 시간 예약에서만 쓴다. 다른 사람 글을 읽는 이벤트 예약에는 주지 않는다.
 */

import { z } from "zod";
import { logger } from "../../../log/logger.js";
import { defineTool } from "../defineTool.js";
import { notInEvent } from "../lib/chatOnly.js";
import { loadCourseEvaluations } from "../lib/courseEvaluations.js";
import { gateTeacher } from "../lib/readGate.js";

const empty = (summary) => ({ summary, courses: [], students: [] });

/** 남은 입력 합계. 교사 몫과 학생 몫(by:학생)을 나눠 센다. 남은 것이 없으면 그렇다고 말한다. */
export const leftLine = (courses = []) => {
  let teacher = 0;
  let student = 0;
  for (const course of courses) {
    for (const item of course?.items || []) {
      if (item.by === "학생") student += item.left || 0;
      else teacher += item.left || 0;
    }
  }
  if (!teacher && !student) return "남은 입력 없음. ";
  const parts = [teacher ? `교사 몫 ${teacher}칸` : "", student ? `학생 몫 ${student}칸` : ""].filter(Boolean);
  return `남은 입력: ${parts.join(", ")}(항목마다 left). `;
};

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
  // 채팅과 시간 예약에서 쓴다. 다른 사람의 글을 읽는 이벤트 예약에서는 뺀다.
  include: notInEvent,
  untrustedOutput: true,
  promptHints: [
    "평가 입력 현황·빈 평가는 get_course_evaluations입니다. 평가 글은 사용자가 내용을 물을 때만 includeText로 보고, 결과에 없는 평가는 만들지 마세요.",
    "by:학생 항목과 studentMissing은 학생 몫이니 교사 빈 평가(missing)와 따로 보이세요.",
    "한 학생의 수업 활동·수업 평가를 물으면 course 없이 student만 넣어 그 학생이 듣는 내 수업들을 한 번에 보세요(내용까지 필요하면 includeText).",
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
      if (found.byStudent) {
        return {
          summary: `「${found.studentQuery}」 학생이 듣는 내 멘토 수업 ${found.courses.length}개의 평가 현황`,
          ...cut,
          courses: found.courses,
        };
      }
      if (!found.detail) {
        const shown =
          found.courses.length < (found.totalCourses || 0)
            ? `멘토 수업 ${found.totalCourses}개 중 ${found.courses.length}개`
            : `멘토 수업 ${found.courses.length}개${found.partial ? "(이상)" : ""}`;
        const ignored = rawArgs.student || rawArgs.includeText ? " 학생 이름과 평가 글은 수업을 하나로 정해야 봅니다." : "";
        return {
          summary: `${shown}. ${leftLine(found.courses)}수업을 하나 고르면 학생별로 봅니다.${ignored}`,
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
        summary: `${found.courses[0].classTitle}: ${who}, 빈 평가가 있는 학생 ${found.missingCount}명${
          found.studentMissingCount ? `, 학생이 쓰는 항목이 빈 학생 ${found.studentMissingCount}명` : ""
        }${listed}`,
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
