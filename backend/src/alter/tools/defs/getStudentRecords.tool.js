/**
 * 열람 권한이 있는 학생 기록. 범위와 항목은 lib/studentRecords.js가 정한다.
 * 학생 한 명의 기록이 나가므로 사람이 보는 채팅에서만 쓴다.
 */

import { z } from "zod";
import { logger } from "../../../log/logger.js";
import { defineTool } from "../defineTool.js";
import { loadStudentRecords } from "../lib/studentRecords.js";
import { gateTeacher } from "../lib/readGate.js";

/** 예약·이벤트 도구 목록에서도 뺀다. runAlterAgent의 chatOnly 거르기와 겹쳐 둔다. */
const chatTools = (deps = {}) => deps.includeScheduleTool !== false && !deps.includeTriggerTool;

const empty = (summary, extra = {}) => ({ summary, items: [], ...extra });

export default defineTool({
  name: "get_student_records",
  label: "학생 기록",
  description:
    "학생 한 명의 학교 기록(기록 양식 항목) 중 내가 볼 수 있는 것. 이번 학기 이 학교 학생만. 주소·연락처 항목은 뺌.",
  input: z
    .object({
      student: z.string().min(1).max(30).describe("학생 이름"),
      grade: z.string().max(20).optional().describe("동명이인일 때 학년"),
      group: z.string().max(20).optional().describe("동명이인일 때 반"),
      item: z.string().max(40).optional().describe("기록 항목 이름 일부"),
    })
    .strict(),
  permission: { roles: ["teacher"], access: "self" },
  readOnly: true,
  chatOnly: true,
  include: chatTools,
  untrustedOutput: true,
  promptHints: [
    "학생 이름을 대고 상담·활동 같은 기록을 물으면 get_my_students 없이 get_student_records를 바로 부르세요. 이름이 여럿 맞으면 고르게 하고 grade·group으로 다시 부르세요.",
  ],
  async handler(ctx, rawArgs = {}) {
    const gate = await gateTeacher(ctx);
    if (!gate.ok) return { ...gate.error, items: [] };
    const schoolId = ctx.school?._id;
    const seasonId = String(ctx.seasonId || ctx.season?._id || "");
    if (!ctx.academyId || !schoolId || !seasonId || !ctx.user?._id) return empty("볼 수 있는 학생 기록 없음");
    try {
      const load = ctx.loadStudentRecords || loadStudentRecords;
      const found = await load({
        academyId: ctx.academyId,
        schoolId,
        seasonId,
        user: ctx.user,
        registration: ctx.registration,
        student: rawArgs.student || "",
        grade: rawArgs.grade || "",
        group: rawArgs.group || "",
        item: rawArgs.item || "",
      });
      if (!found?.student) {
        const matches = found?.matches || [];
        if (!matches.length) return empty("그 이름의 학생이 이번 학기 이 학교에 없습니다.");
        return empty(
          `이름이 맞는 학생 ${matches.length}명${found.moreMatches ? "(이상)" : ""}. 한 명을 골라 주세요.`,
          { matches, ...(found.moreMatches ? { truncated: true } : {}) }
        );
      }
      const who = found.student.name;
      if (!found.items.length) {
        if (!found.namedItems) {
          return empty(found.itemQuery ? "그 이름의 기록 항목이 없습니다." : "학교 기록 양식이 없습니다.", {
            student: found.student,
          });
        }
        return empty(`${who} 학생의 기록 중 볼 권한이 있는 항목이 없습니다.`, { student: found.student });
      }
      const hidden = found.hiddenItems ? `, 권한 없는 항목 ${found.hiddenItems}개 제외` : "";
      const shown =
        found.items.length < found.readableItems
          ? `볼 수 있는 기록 항목 ${found.readableItems}개 중 ${found.items.length}개`
          : `볼 수 있는 기록 항목 ${found.items.length}개`;
      return {
        summary: `${who}: ${shown}${hidden}${found.partial ? "(일부만)" : ""}`,
        ...(found.partial ? { truncated: true } : {}),
        student: found.student,
        items: found.items,
      };
    } catch (err) {
      logger.error(`alter get_student_records: ${err.message}`);
      return { ...empty("학생 기록을 불러오지 못했습니다."), error: "학생 기록을 불러오지 못했습니다." };
    }
  },
});
