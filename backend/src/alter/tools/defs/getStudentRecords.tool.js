/**
 * 열람 권한이 있는 학생 기록. 범위와 항목은 lib/studentRecords.js가 정한다.
 * 학생 정보가 나가므로 채팅과 본인 시간 예약에서만 쓴다. 다른 사람 글을 읽는 이벤트 예약에는 주지 않는다.
 */

import { readLine, readLineAs, readParts } from "../../core/sayLine.js";
import { recordPieces } from "../lib/readParts.js";
import { z } from "zod";
import { logger } from "../../../log/logger.js";
import { defineTool } from "../defineTool.js";
import { notInEvent } from "../lib/chatOnly.js";
import { loadStudentRecords } from "../lib/studentRecords.js";
import { loadItemRecordCounts, recordCountResult } from "../lib/recordCounts.js";
import { keptFromAiText } from "../../../utils/archiveKeptFromAi.js";
import { nameFilterFact } from "../../core/nameFilter.js";
import { quoteWith } from "../../core/particle.js";
import { gateTeacher } from "../lib/readGate.js";

/** 「사랑02」처럼 반 이름 같은 학생 이름을 반으로 읽고, 찾은 항목을 두고 「못 찾았다」고 했다(#3223 127묶음). */
const foundNote = ({ name, grade, group }) =>
  `${quoteWith(name, "은/는")} 학생 이름이고, 그 학생${grade || group ? `(${[grade, group].filter(Boolean).join(" ")})` : ""}을 찾았습니다. items에 있는 항목을 모두 보여 주세요. total이 0이거나 적힌 값이 없는 항목은 아직 적힌 내용이 없다고 적으세요.`;

const empty = (summary, extra = {}) => ({ summary, items: [], ...extra });

/**
 * 권한이 없어 뺀 항목을 이름으로 밝힌다(#1149 그록 재시험). 개수만 적으면 모델이 "볼 수 있는 내용 없음"으로 답해
 * 빈 기록인지 권한 문제인지 사용자가 되물어야 했다. 열람 권한은 기록 양식 항목마다 학교 관리자가 정한다.
 */
export const hiddenFact = ({ hiddenItems = 0, hiddenLabels = [] } = {}) => {
  const names = hiddenLabels.map((label) => `「${label}」`).join(", ");
  const more = hiddenItems > hiddenLabels.length ? ` 외 ${hiddenItems - hiddenLabels.length}개` : "";
  return `이 계정에 열람 권한이 없어 뺀 항목 ${hiddenItems}개${names ? `: ${names}${more}` : ""}. 볼 권한은 학교 관리자가 기록 양식 항목의 권한에서 정합니다.`;
};

/** 학생 이름 자리에 들어온 "전체", "모든 학생" 같은 말. */
export const NOT_A_NAME = /^(?:전체|모두|모든|전원|학생|학생들|전체\s*학생|모든\s*학생|전교생|우리\s*반|반\s*전체|all)(?:\s*학생)?$/i;
export const isNotAName = (text) => NOT_A_NAME.test(String(text || "").trim());
export const ONE_STUDENT_ONLY =
  "학생 기록 내용은 학생 한 명씩만 봅니다. 볼 학생의 이름을 받아 student에 넣어 부르세요. 한 기록 항목에 학생별로 몇 건 있는지, 기록이 없는 학생이 누구인지는 student 「전체」와 item(항목 이름)으로 부르면 코드가 셉니다(학년·반은 grade·group, 기간은 period).";

export default defineTool({
  name: "get_student_records", mcp: "off", studentData: true,
  label: "학생 기록 읽기",
  description:
    "학생 한 명의 학교 기록 중 내가 볼 수 있는 항목(이번 학기 이 학교, 주소·연락처 제외). 전체: 학생별 수·없는 학생.",
  input: z
    .object({
      student: z.string().min(1).max(30).describe("학생 이름 또는 전체"),
      grade: z.string().max(20).optional().describe("학년(동명이인·전체)"),
      group: z.string().max(20).optional().describe("반(동명이인·전체)"),
      item: z.string().max(40).optional().describe("기록 항목 이름 일부"),
      period: z.string().max(30).optional().describe("전체: 기간 2026-12 또는 시작~끝"),
    })
    .strict(),
  permission: { roles: ["teacher"], access: "self" },
  readOnly: true,
  // 채팅과 시간 예약에서 쓴다. 다른 사람의 글을 읽는 이벤트 예약에서는 뺀다.
  include: notInEvent,
  untrustedOutput: true,
  promptHints: [
    "학생 이름을 대고 상담·활동 같은 기록을 물으면 명단 확인 없이 get_student_records를 먼저 부르세요. 이름이 여럿 맞으면 고르게 하고 grade·group으로 다시 부르세요.",
  ],
  async handler(ctx, rawArgs = {}) {
    const gate = await gateTeacher(ctx);
    if (!gate.ok) return { ...gate.error, items: [] };
    const schoolId = ctx.school?._id;
    const seasonId = String(ctx.seasonId || ctx.season?._id || "");
    if (!ctx.academyId || !schoolId || !seasonId || !ctx.user?._id) return empty("볼 수 있는 학생 기록 없음");
    // 이름 없이 부르면 "그 이름의 학생이 없다"가 아니라 이름이 빠졌다고 알려 다시 부르게 한다.
    if (!String(rawArgs.student || "").trim()) {
      return empty("학생 이름이 필요합니다. student에 이름을 넣어 다시 부르세요.");
    }
    // "전체", "학생들"처럼 이름이 아닌 말을 넣으면 "그 이름의 학생이 없다"가 돌아와 한 단계를 버렸다(#768).
    // 한 항목의 학생별 기록 수(#1484): 모델이 한 학생만 읽고 나머지를 0건으로 짐작해 대화마다 수가 달랐다. 코드가 모두 센다.
    // 학년·반·기간을 넣으면 그 안에서 세고 기록 없는 학생(학년·반·담임)도 코드가 적는다(#1735: 학생마다 읽다 단계 한도).
    if (isNotAName(rawArgs.student) && String(rawArgs.item || "").trim()) {
      const count = ctx.loadItemRecordCounts || ctx.deps?.loadItemRecordCounts || loadItemRecordCounts;
      const found = await count({
        academyId: ctx.academyId,
        schoolId,
        seasonId,
        user: ctx.user,
        registration: ctx.registration,
        item: rawArgs.item,
        grade: rawArgs.grade || "",
        group: rawArgs.group || "",
        period: rawArgs.period || "",
      });
      return found.error ? empty(found.error) : recordCountResult(found);
    }
    if (isNotAName(rawArgs.student)) return empty(ONE_STUDENT_ONLY);
    try {
      const load = ctx.loadStudentRecords || ctx.deps?.loadStudentRecords || loadStudentRecords;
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
          readLine(`이름이 맞는 학생 ${matches.length}명${found.moreMatches ? "(이상)" : ""}. 한 명을 골라 주세요.`, found.moreMatches ? "read.studentMatchesMore" : "read.studentMatches", { n: matches.length }),
          { matches, ...(found.moreMatches ? { truncated: true } : {}) }
        );
      }
      const who = found.student.name;
      if (!found.items.length) {
        if (!found.namedItems) {
          // 이름 조건이 비면 볼 수 있는 항목 이름을 함께 적는다. 거르지 않은 항목을 맞는 것처럼 그리지 않게(#1180).
          const summary = found.itemQuery
            ? nameFilterFact({ noun: "기록 항목", query: found.itemQuery, all: found.readableLabels || [], allLabel: `${who} 학생에서 볼 수 있는 항목` })
            : "학교 기록 양식이 없습니다.";
          return empty(summary, { student: found.student });
        }
        if (!found.hiddenItems && found.keptLabels) return empty(readLineAs(keptFromAiText(found.keptLabels), "read.recordsKept", { names: found.keptLabels.map((label) => `「${label}」`).join(", ") }, "「"), { student: found.student });
        return empty(readLineAs(`${who} 학생 기록: ${hiddenFact(found)} 빈 기록이 아니라 권한 문제입니다.`, found.hiddenLabels?.length && found.hiddenItems <= found.hiddenLabels.length ? "read.recordsHiddenNames" : "read.recordsHidden", { who, n: found.hiddenItems || 0, ...(found.hiddenLabels?.length && found.hiddenItems <= found.hiddenLabels.length ? { names: found.hiddenLabels.map((label) => `「${label}」`).join(", ") } : {}) }, `${who} 학생 기록: 이 계정에`), { student: found.student });
      }
      const hidden = `${found.hiddenItems ? `. ${hiddenFact(found)}` : ""}${found.keptLabels ? `. ${keptFromAiText(found.keptLabels)}` : ""}`;
      const shown =
        found.items.length < found.readableItems
          ? `볼 수 있는 기록 항목 ${found.readableItems}개 중 ${found.items.length}개`
          : `볼 수 있는 기록 항목 ${found.items.length}개`;
      return {
        summary: readParts(`${who}: ${found.itemQuery ? `이름에 ${quoteWith(found.itemQuery, "이/가")} 든 ` : ""}${shown}${found.partial ? "(일부만)" : ""}${hidden}`, `${who}: ${found.itemQuery ? `이름에 ${quoteWith(found.itemQuery, "이/가")} 든 ` : ""}${shown}${found.partial ? "(일부만)" : ""}`, recordPieces({ who, n: found.items.length, total: found.items.length < found.readableItems ? found.readableItems : 0, query: found.itemQuery, partial: found.partial })),
        ...(found.partial ? { truncated: true } : {}),
        student: found.student,
        note: foundNote(found.student),
        items: found.items,
      };
    } catch (err) {
      logger.error(`alter get_student_records: ${err.message}`);
      return { ...empty("학생 기록을 불러오지 못했습니다."), error: "학생 기록을 불러오지 못했습니다." };
    }
  },
});
