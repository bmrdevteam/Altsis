/**
 * 내가 담임·부담임으로 맡은 학생과 내 수업 수강생 명단.
 * 범위는 lib/myStudents.js가 조회 조건에서 정한다. 이름·학년·반·관계만 나간다.
 * 학생 이름 명단이라 사람이 보고 있는 채팅에서만 쓴다. 예약·이벤트 실행에는 나가지 않는다.
 */

import { z } from "zod";
import { logger } from "../../../log/logger.js";
import { defineTool } from "../defineTool.js";
import { MY_STUDENTS_LIMIT, listMyStudents } from "../lib/myStudents.js";
import { gateTeacher } from "../lib/readGate.js";

/** 예약·이벤트 도구 목록에서도 뺀다. runAlterAgent의 chatOnly 거르기와 겹쳐 둔다. */
const chatTools = (deps = {}) => deps.includeScheduleTool !== false && !deps.includeTriggerTool;

const empty = (summary) => ({ summary, count: 0, total: 0, students: [] });

export default defineTool({
  name: "get_my_students",
  label: "내 학생",
  description:
    "내가 담임·부담임인 학생과 내 수업 수강생의 이름·학년·반. 이번 학기·이 학교만. 연락처·아이디·평가는 없습니다.",
  input: z
    .object({
      scope: z.enum(["homeroom", "courses", "all"]).optional().describe("homeroom 담임·부담임, courses 수업, all 둘 다"),
      course: z.string().max(80).optional().describe("수업 이름 일부. 주면 그 수업 수강생만"),
      limit: z.number().int().min(1).max(MY_STUDENTS_LIMIT).optional(),
    })
    .strict(),
  permission: { roles: ["teacher"], access: "self" },
  readOnly: true,
  chatOnly: true,
  include: chatTools,
  untrustedOutput: true,
  promptHints: [
    "맡은 학생·우리 반·내 수업 수강생 명단은 get_my_students만 보세요. 결과에 없는 이름은 만들지 마세요. 학생 기록 열람은 명단과 따로 get_student_records가 판단합니다.",
  ],
  async handler(ctx, rawArgs = {}) {
    const gate = await gateTeacher(ctx);
    if (!gate.ok) return { ...gate.error, students: [] };
    const schoolId = ctx.school?._id;
    const seasonId = String(ctx.seasonId || ctx.season?._id || "");
    const userId = ctx.user?._id;
    if (!ctx.academyId || !schoolId || !seasonId || !userId) return empty("맡은 학생 없음");
    try {
      const load = ctx.listMyStudents || listMyStudents;
      const found = await load({
        academyId: ctx.academyId,
        schoolId,
        seasonId,
        userId,
        scope: rawArgs.scope || "all",
        course: rawArgs.course || "",
        limit: rawArgs.limit,
      });
      const students = found?.students || [];
      const total = Number(found?.total) || students.length;
      if (found?.courseQuery && !(found.courses || []).length) {
        return empty("그 이름의 내 수업이 없습니다.");
      }
      if (!students.length) return { ...empty("맡은 학생 없음"), courses: found?.courses || [] };
      const cut = total > students.length || found?.partial === true;
      return {
        summary: cut ? `학생 ${total}명${found?.partial ? " 이상" : ""} 중 ${students.length}명` : `학생 ${total}명`,
        count: students.length,
        total,
        ...(cut ? { truncated: true } : {}),
        courses: found.courses || [],
        students,
      };
    } catch (err) {
      logger.error(`alter get_my_students: ${err.message}`);
      return { ...empty("학생 명단을 불러오지 못했습니다."), error: "학생 명단을 불러오지 못했습니다." };
    }
  },
});
