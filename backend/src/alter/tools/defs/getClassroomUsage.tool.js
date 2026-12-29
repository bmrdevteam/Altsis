/**
 * 강의실 사용 현황(교사): 학기 강의실마다 어느 요일·교시에 어떤 수업이 쓰는지, 그리고 한 요일·교시에 빈 강의실.
 * #905: 「월요일 3교시에 비어 있는 강의실 있어?」에 학사 검색은 강의실↔수업 짝만 주고 요일·교시를 주지 않았고,
 * 강의실 현황 화면은 고른 강의실 하나만 보여 줘 Alter가 「특정할 수 없다」고 답했다.
 * 빈 강의실은 모델이 셈하지 않고 여기서 코드가 셈한다.
 */

import { readLine } from "../../core/sayLine.js";
import { weekdayKey } from "../lib/readParts.js";
import { z } from "zod";
import { logger } from "../../../log/logger.js";
import { Season, Syllabus } from "../../../models/index.js";
import { defineTool } from "../defineTool.js";
import { wantsBoardWork } from "../lib/boardWork.js";
import { notInEvent } from "../lib/chatOnly.js";
import { clip } from "../lib/compact.js";
import { gateTeacher } from "../lib/readGate.js";
import { blockDay, blockPeriod } from "../lib/timeBlock.js";

const DAYS = ["월", "화", "수", "목", "금", "토", "일"];
const COURSE_CAP = 400;
const SLOT_RE = /(?<![가-힣])([월화수목금토일])(?:요일)?\s*(\d{1,2})\s*교시/;

/** 「월요일 3교시」에서 요일·교시. 없으면 null. */
export const slotInMessage = (message = "") => {
  const m = String(message || "").match(SLOT_RE);
  return m ? { day: m[1], period: Number(m[2]) } : null;
};

const roomName = (value) => String(value || "").trim();

/**
 * 강의실별 사용과 빈 강의실을 코드로 셈한다.
 * @param {{ rooms?: string[], courses?: Array<{ classTitle?: string, classroom?: string, time?: object[] }>, day?: string, period?: number, classroom?: string }} input
 */
export const classroomUsage = ({ rooms = [], courses = [], day, period, classroom } = {}) => {
  const listed = [...new Set((rooms || []).map(roomName).filter(Boolean))];
  const usedOnly = [...new Set((courses || []).map((c) => roomName(c?.classroom)).filter((r) => r && !listed.includes(r)))];
  let all = [...listed, ...usedOnly];
  const only = roomName(classroom);
  if (only) all = all.filter((room) => room === only);
  const uses = new Map(all.map((room) => [room, []]));
  let untimed = 0;
  for (const course of courses || []) {
    const room = roomName(course?.classroom);
    if (!uses.has(room)) continue;
    const blocks = (Array.isArray(course?.time) ? course.time : [])
      .map((b) => ({ day: blockDay(b), period: blockPeriod(b) }))
      .filter((b) => DAYS.includes(b.day) && b.period != null);
    if (!blocks.length) untimed += 1;
    for (const b of blocks) uses.get(room).push({ ...b, classTitle: clip(course?.classTitle, 60) || "제목 없는 수업" });
  }
  const order = (a, b) => DAYS.indexOf(a.day) - DAYS.indexOf(b.day) || a.period - b.period;
  const roomRows = all.map((room) => ({
    room,
    listed: listed.includes(room),
    uses: uses.get(room).sort(order).map((u) => `${u.day} ${u.period}교시 ${u.classTitle}`),
  }));
  const out = { rooms: roomRows, roomCount: all.length };
  if (untimed) out.untimedCourses = untimed;
  if (usedOnly.length) out.notInSeasonList = usedOnly;
  const slotDay = DAYS.includes(String(day || "").slice(0, 1)) ? String(day).slice(0, 1) : "";
  const slotPeriod = Number(period);
  if (slotDay && Number.isInteger(slotPeriod) && slotPeriod > 0) {
    const busy = [];
    const free = [];
    for (const room of all) {
      const at = uses.get(room).filter((u) => u.day === slotDay && u.period === slotPeriod);
      if (at.length) busy.push({ room, classTitles: at.map((u) => u.classTitle) });
      else free.push(room);
    }
    const slot = `${slotDay}요일 ${slotPeriod}교시`;
    const busyText = busy.length ? busy.map((b) => `${b.room}(${b.classTitles.join(", ")})`).join(", ") : "없음";
    const freeText = free.length ? free.join(", ") : "없음";
    Object.assign(out, {
      slot,
      busy,
      free,
      summary: readLine(`${slot} 사용 중인 강의실 ${busy.length}개: ${busyText}. 비어 있는 강의실 ${free.length}개(학기 강의실 ${all.length}개 중): ${freeText}.`, busy.length ? "read.roomsBusy" : "read.roomsBusyNone", { daySay: weekdayKey(slotDay), period: slotPeriod, ...(busy.length ? { n: busy.length, list: busyText } : {}) }),
    });
  } else {
    const lines = roomRows.map((row) => `${row.room}: ${row.uses.length ? row.uses.join(", ") : "쓰는 수업 없음"}`);
    out.summary = all.length ? `강의실 ${all.length}개 사용(요일·교시): ${lines.join(" / ")}` : "이 학기에 등록된 강의실과 강의실을 적은 수업이 없습니다.";
  }
  if (untimed) out.summary += ` 시간이 비어 있는 수업 ${untimed}개는 셈에서 뺐습니다.`;
  return out;
};

const loadUsage = async (ctx, seasonId, schoolId) => {
  const [season, courses] = await Promise.all([
    Season(ctx.academyId).findById(seasonId).select("classrooms").lean(),
    Syllabus(ctx.academyId)
      .find({ season: seasonId, school: schoolId })
      .select("classTitle classroom time")
      .limit(COURSE_CAP)
      .lean(),
  ]);
  return { rooms: season?.classrooms || [], courses: courses || [] };
};

export default defineTool({
  name: "get_classroom_usage", mcp: "read", studentData: false,
  label: "강의실 사용",
  activity: "강의실 사용 현황 읽는 중",
  description:
    "이번 학기 강의실마다 쓰는 수업의 요일·교시를 읽습니다. day와 period를 주면 그 시간에 쓰는 강의실과 비어 있는 강의실을 코드가 셈해 돌려줍니다.",
  input: z
    .object({
      day: z.string().trim().max(4).optional().describe("요일 한 글자(월~일)"),
      period: z.number().int().min(1).max(15).optional().describe("교시 번호"),
      classroom: z.string().trim().max(40).optional().describe("강의실 하나만 볼 때 이름"),
    })
    .strict(),
  permission: { roles: ["teacher"], access: "self" },
  readOnly: true,
  untrustedOutput: true,
  promptHints: ["빈 강의실·강의실별 시간은 get_classroom_usage의 free·rooms로 답하세요(화면은 강의실 하나만 보입니다)."],
  include: (deps = {}) => notInEvent(deps) && wantsBoardWork(deps, "classroom"),
  async handler(ctx, rawArgs = {}) {
    const gate = await gateTeacher(ctx);
    if (!gate.ok) return { ...gate.error, rooms: [] };
    const schoolId = ctx.school?._id;
    const seasonId = String(ctx.seasonId || ctx.season?._id || "");
    if (!ctx.academyId || !schoolId || !seasonId) return { summary: "학기를 알 수 없어 강의실을 읽지 못했습니다.", rooms: [] };
    // 모델이 요일·교시를 빠뜨려도 사용자 말에 있으면 그 시간으로 셈한다.
    const asked = rawArgs.day && rawArgs.period ? null : slotInMessage(ctx.userMessage ?? ctx.message ?? "");
    try {
      const load = ctx.loadClassroomUsage || loadUsage;
      const { rooms, courses } = await load(ctx, seasonId, schoolId);
      return classroomUsage({
        rooms,
        courses,
        day: rawArgs.day || asked?.day,
        period: rawArgs.period || asked?.period,
        classroom: rawArgs.classroom,
      });
    } catch (err) {
      logger.error(`alter get_classroom_usage: ${err.message}`);
      return { summary: "강의실 사용 현황을 읽지 못했습니다.", error: "강의실 사용 현황을 읽지 못했습니다.", rooms: [] };
    }
  },
});
