/**
 * 내가 담임·부담임으로 맡은 학생과 내 수업 수강생 명단.
 * 범위는 lib/myStudents.js가 조회 조건에서 정한다. 이름·학년·반·관계만 나간다.
 * 학생 정보가 나가므로 채팅과 본인 시간 예약에서만 쓴다. 다른 사람 글을 읽는 이벤트 예약에는 주지 않는다.
 */

import { readLine } from "../../core/sayLine.js";
import { z } from "zod";
import { logger } from "../../../log/logger.js";
import { defineTool } from "../defineTool.js";
import { notInEvent } from "../lib/chatOnly.js";
import { MY_STUDENTS_LIMIT, listMyStudents } from "../lib/myStudents.js";
import { gateTeacher } from "../lib/readGate.js";
import { isSchoolManager } from "../../../utils/schoolManager.js";
import { focusCourse } from "../lib/courseTabLink.js";
import { SCHOOL_REACH_NOTE, readsSchoolCourses } from "../lib/courseReach.js";
import { count, stated, withMustSay } from "../../core/counts.js";

const empty = (summary) => ({ summary, count: 0, total: 0, students: [] });

/**
 * 학년별 인원 표와 꼭 전할 사실. 담임·부담임 반 학생이 있으면 수업에서만 만나는 학생과 열을 나눈다.
 * 9차 측정: 학년별 합계만 답하고 담임반과 수업 학생을 나누지 않았으며, 기준 학기를 말하지 않았다.
 * @param {{ grade: string, homeroom: number, coursesOnly: number }[]} counts
 * @param {string} term 기준 학기 이름("2026학년도 4쿼터"). 없으면 ""
 */
export const studentCountView = (counts = [], term = "") => {
  if (!counts.length) return {};
  const homeroom = counts.reduce((sum, row) => sum + row.homeroom, 0);
  const coursesOnly = counts.reduce((sum, row) => sum + row.coursesOnly, 0);
  const total = homeroom + coursesOnly;
  const gradeName = (grade) => grade || "학년 미기재";
  const split = homeroom > 0 && coursesOnly > 0;
  const lines = split
    ? [
        "| 학년 | 담임·부담임 반 | 수업에서만 | 합계 |",
        "| --- | ---: | ---: | ---: |",
        ...counts.map((row) => `| ${gradeName(row.grade)} | ${row.homeroom}명 | ${row.coursesOnly}명 | ${row.homeroom + row.coursesOnly}명 |`),
        `| **합계** | ${homeroom}명 | ${coursesOnly}명 | **${total}명** |`,
      ]
    : [
        "| 학년 | 학생 수 |",
        "| --- | ---: |",
        ...counts.map((row) => `| ${gradeName(row.grade)} | ${row.homeroom + row.coursesOnly}명 |`),
        `| **합계** | **${total}명** |`,
      ];
  // 맡은 학생 합은 코드가 부분(담임 반·수업에서만)에서 센다(core/counts).
  const facts = [
    split
      ? count({ what: "맡은 학생", parts: [{ label: "담임·부담임 반", n: homeroom }, { label: "수업에서만", n: coursesOnly }] })
      : count({ what: "맡은 학생", n: total }),
    ...(term ? [stated("기준", term)] : []),
  ];
  return { table: counts.length > 1 || split ? lines.join("\n") : undefined, mustSay: facts };
};

/**
 * 꼭 전할 사실은 요청의 범위를 따른다. 사용자가 이번 말에서 내 수업 하나를 이름으로 말했는데 모델이 수업을 좁히지 않고
 * 불렀거나 더 넓은 이름("과학" → 1·2학년 과학)으로 불렀으면, 결과 전체 합계는 답의 범위가 아니다(2026-12-12 측정: "1학년 과학 듣는 학생 명단"에 14명을 답했는데
 * "맡은 학생: 모두 30명 / 기준: 2026 2학기"가 답 끝에 붙어 범위가 다른 숫자가 섞임). 그 수업 수강생 수를 사실로 내고
 * 전체 학년별 표는 내지 않는다. 이름이 두 수업에 똑같이 맞으면 고르지 않고 전체를 그대로 둔다.
 * @returns {{ title: string, count: number } | null}
 */
export const requestedCourse = (found = {}, userMessage = "") => {
  const titles = Array.isArray(found?.courses) ? found.courses : [];
  // 결과가 그 수업 하나뿐이면 결과의 셈이 곧 요청 범위다.
  if (titles.length < 2) return null;
  const course = focusCourse(titles.map((classTitle) => ({ classTitle })), [userMessage]);
  const count = Number(found?.byCourse?.[course?.classTitle]);
  return course && count > 0 ? { title: course.classTitle, count } : null;
};

const clipArg = (text) => String(text || "").replace(/\s+/g, " ").trim().slice(0, 20);

const termOf = (season) => [season?.year, season?.term].map((v) => String(v || "").trim()).filter(Boolean).join(" ");

export default defineTool({
  name: "get_my_students", mcp: "off", studentData: true,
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
  // 채팅과 시간 예약에서 쓴다. 다른 사람의 글을 읽는 이벤트 예약에서는 뺀다.
  include: notInEvent,
  untrustedOutput: true,
  promptHints: [
    "맡은 학생·우리 반·내 수업 수강생 명단은 get_my_students만 보세요. 학생 기록 열람은 명단과 따로 get_student_records가 판단합니다.",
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
        schoolWide: readsSchoolCourses(ctx.user, schoolId),
      });
      let students = found?.students || [];
      let total = Number(found?.total) || students.length;
      if (found?.courseQuery && !(found.courses || []).length) {
        return empty(readsSchoolCourses(ctx.user, schoolId) ? "그 이름의 수업이 내 수업과 이 학교 전체 수업 모두에 없습니다." : "그 이름의 내 수업이 없습니다.");
      }
      // 학교 관리자가 맡지 않은 수업을 이름으로 찾았으면(#1179) 그 수업 수강생 명단이다. 「내 학생」이라 부르지 않게 먼저 밝힌다.
      const reachNote = found?.reach === "school" ? `${SCHOOL_REACH_NOTE} ` : "";
      // 학교 관리자는 담임이 아니어도 학생 기록 등은 전교생이 대상이다. 「맡은 학생뿐」으로 일러 주지 않게 함께 적는다(#1149).
      const managerNote = isSchoolManager(ctx.user, schoolId) ? " 이 계정은 학교 관리자라 학생 기록 저장 같은 일은 이 명단과 상관없이 이 학교 학생 모두가 대상입니다." : "";
      if (!students.length) return { ...empty(`맡은 학생 없음(담임·부담임 반과 내 수업 기준).${managerNote}`), courses: found?.courses || [] };
      // 셈이 잘린 명단(partial)이면 표와 사실을 내지 않는다. 덜 센 숫자를 확정된 것처럼 붙이면 안 된다.
      const asked = found?.partial ? null : requestedCourse(found, ctx.userMessage);
      // 모델이 수업으로 좁히려 했는데 이름이 넓어("과학") 여러 수업이 걸렸으면, 이번 말이 가리킨 수업으로 명단을 좁힌다.
      // 명단이 잘리지 않았을 때만. 잘린 명단을 거르면 빠진 학생이 생긴다.
      const narrowed = Boolean(asked && rawArgs.course && total <= students.length);
      if (narrowed) {
        students = students.filter((row) => (row.relations || []).includes(asked.title));
        total = students.length;
      }
      const cut = total > students.length || found?.partial === true;
      const view = found?.partial
        ? {}
        : asked
          ? { mustSay: [count({ what: `${asked.title} 수강생`, n: asked.count })] }
          : studentCountView(found?.counts || [], termOf(ctx.season));
      return {
        summary: readLine(`${reachNote}${cut ? `학생 ${total}명${found?.partial ? " 이상" : ""} 중 ${students.length}명` : `학생 ${total}명`}${
          narrowed
            ? `. ‘${clipArg(rawArgs.course)}’에 맞는 수업 중 요청한 ${asked.title} 수강생만 보였습니다`
            : asked
              ? `. 요청한 ${asked.title} 수강생은 ${asked.count}명(relations에 그 수업이 있는 학생)`
              : ""
        }${view.table ? ". 학년별로 보일 때는 table을 그대로 옮기세요." : ""}`, cut ? (found?.partial ? "read.studentsOfMore" : "read.studentsOf") : "read.students", cut ? { total, n: students.length } : { n: total }),
        ...(view.table ? { table: view.table } : {}),
        ...withMustSay(view.mustSay),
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
