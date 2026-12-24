/**
 * 학교 시간대를 저장한 학원의 Alter: 모델이 적은 시각은 학교 시각으로 읽고, 저장된 시각은 학교 시각으로 적는다.
 * 저장하지 않은 학원(문맥에 시간대가 없거나 서울)은 전과 같다 — 서울 골든은 tests/tz/checkSeoulGolden.mjs가 본다.
 */
import fs from "fs";
import path from "path";
import { plan as planEvent } from "../defs/createCalendarEvent.tool.js";
import { auditRange } from "../defs/readAlterAudits.tool.js";
import { askedSlots } from "../defs/getMyCourses.tool.js";
import { planGoogleEvent, projectGoogleEvent } from "../lib/googleEvents.js";
import { planEventUpdate, eventLabel } from "../lib/personalEventPlan.js";
import { parseSeoulDateTime } from "../lib/settingsCatalog.js";
import { classOccurrences } from "../lib/myClasses.js";
import { loadDateEventsNote } from "../lib/dateEvents.js";
import { savedAt } from "../lib/editableActivity.js";
import { shortStamp } from "../lib/confirmationLines.js";
import { allDayParts, rangeError, RANGE_ERROR, wallDateTime, wallParts, wallRangeEdge, wallStamp, zoneOpt } from "../lib/wallTime.js";
import { kstToday, mentionedDates, calendarLines, koDateLabel } from "../../core/koDates.js";
import { pinArgYears } from "../../core/givenYears.js";

const NY = "America/New_York";
const ny = { timeZone: NY };
const seoul = { timeZone: "Asia/Seoul" };
// 서울 12/25(금) 01:00 = 뉴욕 12/24(목) 11:00
const now = new Date("2026-12-24T16:00:00Z");
const iso = (date) => date.toISOString();

describe("모델이 적은 시각은 학교 시각이다", () => {
  test("「내일 9시에 일정」: 뉴욕 학원은 뉴욕의 내일 09:00", () => {
    const [tomorrow] = mentionedDates("내일 9시에 회의 일정 넣어 줘", now, NY);
    expect(koDateLabel(tomorrow)).toBe("12월 25일(금)");
    expect(koDateLabel(mentionedDates("내일 9시에 회의 일정 넣어 줘", now)[0])).toBe("12월 26일(토)");
    const next = planEvent({ title: "회의", date: "2026-12-25", startTime: "09:00" }, ny);
    expect([iso(next.start), iso(next.end)]).toEqual(["2026-12-25T14:00:00.000Z", "2026-12-25T15:00:00.000Z"]);
    expect(next.label).toContain("2026년 12월 25일 (금) 09:00");
    // 서울 학원(문맥에 없음 = 서울 명시)은 전과 같은 순간이다.
    const old = planEvent({ title: "회의", date: "2026-12-25", startTime: "09:00" });
    expect(iso(old.start)).toBe("2026-12-25T00:00:00.000Z");
    expect(iso(planEvent({ title: "회의", date: "2026-12-25", startTime: "09:00" }, seoul).start)).toBe(iso(old.start));
  });

  test("종일 일정은 어느 시간대든 그 날짜의 UTC 0시로 담고, 그 날짜로 되읽는다", () => {
    const next = planEvent({ title: "개교기념일", date: "2026-12-25" }, ny);
    expect(iso(next.start)).toBe("2026-12-25T00:00:00.000Z");
    expect(next.label).toContain("12월 25일 (금)");
    expect([allDayParts(next.start, ny), allDayParts(next.start), wallStamp(next.start, true, ny)]).toEqual(["2026-12-25", "2026-12-25", "2026-12-25"]);
    // UTC 0시가 아닌 값(다른 경로로 저장된 종일 일정의 끝)은 학교 시각의 날짜다.
    expect([allDayParts(new Date("2026-12-18T23:59:59Z")), allDayParts(new Date("2026-12-18T23:59:59Z"), ny)]).toEqual(["2026-12-19", "2026-12-18"]);
  });

  test("일정 고치기: 시각만 바꾸면 같은 학교 날짜의 그 시각", () => {
    const event = { title: "상담", start: new Date("2026-12-25T14:00:00Z"), end: new Date("2026-12-25T15:00:00Z"), isAllDay: false };
    const moved = planEventUpdate(event, { startTime: "13:00" }, ny);
    expect(iso(moved.patch.start)).toBe("2026-12-25T18:00:00.000Z");
    expect(String(eventLabel(event, ny))).toContain("12월 25일 (금) 09:00 ~ 10:00");
    expect(String(eventLabel(event))).toContain("12월 25일 (금) 23:00 ~ 2026년 12월 26일 (토) 00:00");
  });

  test("조회 기간·마감·감사 로그의 하루도 학교의 하루", () => {
    expect([iso(wallRangeEdge("2026-12-24", "start", ny)), iso(wallRangeEdge("2026-12-24", "end", ny))]).toEqual(["2026-12-24T05:00:00.000Z", "2026-12-25T04:59:59.999Z"]);
    expect(iso(wallRangeEdge("2026-12-24", "end"))).toBe("2026-12-24T14:59:59.999Z");
    // 서머타임으로 23시간인 날도 그날의 끝은 다음 날 시작 1ms 전이다.
    expect(iso(wallRangeEdge("2026-03-08", "end", ny))).toBe("2026-03-09T03:59:59.999Z");
    expect(iso(parseSeoulDateTime("2026-12-20", "end", ny))).toBe("2026-12-21T04:59:00.000Z");
    expect(iso(parseSeoulDateTime("2026-12-20 18:00", "end"))).toBe("2026-12-20T09:00:00.000Z");
    const range = auditRange({}, now, ny);
    expect([range.label, iso(range.from)]).toEqual(["2026-12-24", "2026-12-24T05:00:00.000Z"]);
    expect(auditRange({}, now).label).toBe("2026-12-25");
    expect(iso(auditRange({ day: "2026-02-30" }, now).from)).toBe("2026-03-01T15:00:00.000Z"); // 전처럼 다음 달로 넘겨 읽는다
    // 기간 끝: 서울은 「시작 + 일수×24시간 - 1ms」와 같고(전과 같다), 서머타임이 바뀌는 날이 낀 학교는 마지막 날의 끝이다.
    for (const [day, days] of [["2026-12-25", 1], ["2026-03-07", 3], ["2026-10-30", 31], ["2026-02-30", 2], ["2026-12-25", 99], ["2026-12-25", 0]]) {
      const seoul = auditRange({ day, days }, now);
      expect(iso(seoul.to)).toBe(iso(new Date(seoul.from.getTime() + Math.min(Math.max(Number(days) || 1, 1), 31) * 86400000 - 1)));
    }
    expect(iso(auditRange({ day: "2026-03-07", days: 2 }, now, ny).to)).toBe("2026-03-09T03:59:59.999Z"); // 3/8은 23시간
    expect(iso(auditRange({ day: "2026-11-01", days: 1 }, now, ny).to)).toBe("2026-11-02T04:59:59.999Z"); // 11/1은 25시간
    expect(Number.isNaN(auditRange({ day: "2026-13-01" }, now).to.getTime())).toBe(true);
    expect(rangeError(ny)).toBe(RANGE_ERROR.replace("한국 시간", `학교 시간(${NY})`));
    expect(rangeError({})).toBe(RANGE_ERROR);
  });

  test("해 없이 말한 날짜의 해도 학교의 오늘에서 가깝게 잡는다", () => {
    const newYear = new Date("2026-12-31T16:00:00Z"); // 서울 2027-01-01 01:00, 뉴욕 2026-12-31 11:00
    expect(new Date(kstToday(newYear)).toISOString().slice(0, 10)).toBe("2027-01-01");
    expect(new Date(kstToday(newYear, NY)).toISOString().slice(0, 10)).toBe("2026-12-31");
    expect(pinArgYears({ date: "2025-12-31" }, "12월 31일에 종업식", newYear, NY).args.date).toBe("2026-12-31");
  });
});

describe("저장된 시각은 학교 시각으로 적는다", () => {
  const at = new Date("2026-12-24T16:00:00Z");
  test("「오늘」과 시각 글", () => {
    expect([wallParts(at, ny), wallParts(at)]).toEqual([{ date: "2026-12-24", time: "11:00" }, { date: "2026-12-25", time: "01:00" }]);
    expect([wallStamp(at, false, ny), wallStamp(at)]).toEqual(["2026-12-24 11:00", "2026-12-25 01:00"]);
    expect([shortStamp(at, ny), shortStamp(at)]).toEqual(["12-24 11:00", "12-25 01:00"]);
    expect([savedAt({ updatedAt: at }, ny), savedAt({ updatedAt: at })]).toEqual(["12월 24일 11:00", "12월 25일 01:00"]);
    expect(calendarLines(at, { zone: NY })).toContain("내일 12/25(금)");
    expect(calendarLines(at)).toContain("내일 12/26(토)");
  });

  test("구글 캘린더: 순간은 그대로, 표기 시간대만 학교 시간대", () => {
    const next = planGoogleEvent({ title: "회의", date: "2026-12-25", startTime: "09:00" }, ny);
    expect(next.body.start).toEqual({ dateTime: "2026-12-25T14:00:00.000Z", timeZone: NY });
    expect(planGoogleEvent({ title: "회의", date: "2026-12-25", startTime: "09:00" }).body.start).toEqual({ dateTime: "2026-12-25T00:00:00.000Z", timeZone: "Asia/Seoul" });
    expect(projectGoogleEvent({ id: "g1", summary: "회의", start: { dateTime: "2026-12-25T14:00:00Z" }, end: { dateTime: "2026-12-25T15:00:00Z" } }, ny).start).toBe("2026-12-25 09:00");
  });

  test("수업 시간표의 수업도 학교 시각의 그 교시다", () => {
    const sources = [{ sourceType: "syllabus", id: "s1", title: "수학", time: [{ label: "금1", day: "금", start: "09:00", end: "09:50" }] }];
    const span = { queryStart: wallDateTime("2026-12-25", "00:00", ny), queryEnd: wallRangeEdge("2026-12-25", "end", ny) };
    const [one] = classOccurrences({ sources, ...span, at: NY });
    expect(iso(one.start)).toBe("2026-12-25T14:00:00.000Z");
  });

  test("요청에 나온 날짜의 학교 일정: 학교의 그날 하루를 읽는다", async () => {
    const reads = [];
    const ctx = { ...ny, academyId: "a", school: { _id: "s" }, listSchoolEvents: async (...args) => (reads.push(args), []) };
    await loadDateEventsNote(ctx, "내일 일정 알려 줘", now);
    expect(iso(reads[0][2])).toBe("2026-12-25T05:00:00.000Z");
    expect(reads[0][4]).toEqual({ timeZone: NY });
    const old = [];
    await loadDateEventsNote({ academyId: "a", school: { _id: "s" }, listSchoolEvents: async (...args) => (old.push(args), []) }, "내일 일정 알려 줘", now);
    expect([iso(old[0][2]), iso(old[0][3]), old[0][4]]).toEqual(["2026-12-25T15:00:00.000Z", "2027-01-02T14:59:59.999Z", {}]);
    expect(zoneOpt(seoul)).toEqual({});
  });

  test("수업 시간표 질문의 「오늘」도 학교의 오늘", () => {
    expect(askedSlots("오늘 3교시 뭐야", now, NY)[0]?.day).toBe("목");
    expect(askedSlots("오늘 3교시 뭐야", now)[0]?.day).toBe("금");
  });
});

describe("시각 헬퍼를 부르는 자리는 모두 문맥(시간대)을 넘긴다", () => {
  // 맨 끝 인자(문맥 또는 시간대 이름)까지의 인자 수. 빠뜨리면 그 자리만 서울로 읽어 한 턴 안에서 시각이 갈린다.
  const ARITY = { seoulDateTime: 3, wallDateTime: 3, seoulParts: 2, wallParts: 2, seoulRangeEdge: 3, wallRangeEdge: 3, allDayParts: 2, seoulLabel: 2, wallLabel: 2, allDayLabel: 2, seoulStamp: 3, wallStamp: 3, readRangeLabel: 3 };
  // 까닭이 있어 시간대 없이 부르는 자리: 날짜 글이 실제 날짜인지만 본다(시간대와 무관).
  const LEFT = new Set(["alter/tools/lib/dayPrep.js seoulDateTime"]);
  const srcDir = path.join(__dirname, "..", "..", "..");
  const walk = (dir) =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) return ["node_modules", "__tests__", "eval"].includes(entry.name) ? [] : walk(full);
      return entry.name.endsWith(".js") ? [full] : [];
    });
  const argsAt = (text, open) => {
    let depth = 0;
    for (let i = open; i < text.length; i += 1) {
      if (text[i] === "(") depth += 1;
      else if (text[i] === ")" && (depth -= 1) === 0) return text.slice(open + 1, i);
    }
    return "";
  };
  const countArgs = (args) => {
    let depth = 0;
    let count = args.trim() ? 1 : 0;
    for (const ch of args) {
      if ("([{".includes(ch)) depth += 1;
      else if (")]}".includes(ch)) depth -= 1;
      else if (ch === "," && depth === 0) count += 1;
    }
    return count;
  };

  test("src 전체", () => {
    const calls = new RegExp(`(?<![\\w.])(${Object.keys(ARITY).join("|")})\\(`, "g");
    const missing = [];
    for (const file of walk(srcDir)) {
      const rel = path.relative(srcDir, file).split(path.sep).join("/");
      if (rel === "alter/tools/lib/wallTime.js") continue;
      const text = fs.readFileSync(file, "utf8");
      for (const hit of text.matchAll(calls)) {
        const args = argsAt(text, hit.index + hit[0].length - 1);
        if (countArgs(args) < ARITY[hit[1]] && !LEFT.has(`${rel} ${hit[1]}`)) missing.push(`${rel}: ${hit[1]}(${args.slice(0, 50)})`);
      }
    }
    expect(missing).toEqual([]);
  });
});
