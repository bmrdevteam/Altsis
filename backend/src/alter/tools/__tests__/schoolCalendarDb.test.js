/**
 * 학교 일정 도구의 실제 조회 경로: get_calendar → schoolCalendar → Mongo.
 * 날짜만 받은 기간을 한국 시간 하루로 읽는지, 시각을 한국 시간으로 돌려주는지 본다.
 */
import mongoose from "mongoose";
import { CalendarEvent } from "../../../models/index.js";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../eval/mongo.js";
import { getTool } from "../registry.js";

const user = { _id: new mongoose.Types.ObjectId(), auth: "member", userId: "t1", userName: "김교사" };
const schoolId = new mongoose.Types.ObjectId();
const otherSchoolId = new mongoose.Types.ObjectId();
const ctx = {
  academyId: EVAL_ACADEMY,
  user,
  school: { _id: schoolId },
  registration: { role: "teacher" },
  mode: "chat",
};

const make = (extra = {}) =>
  CalendarEvent(EVAL_ACADEMY).create({
    title: "행사",
    isAllDay: false,
    scope: "school",
    school: schoolId,
    user: user._id,
    ...extra,
  });

const read = (args) => getTool("get_calendar").handler(ctx, args);

beforeAll(async () => {
  await startEvalMongo();
  await Promise.all([
    // 2099-12-12(한국 시간) 하루 안의 일정 셋.
    make({ title: "아침 조회", start: new Date("2099-12-11T23:00:00Z"), end: new Date("2099-12-11T23:30:00Z") }),
    make({ title: "학부모 상담", start: new Date("2099-12-12T05:00:00Z"), end: new Date("2099-12-12T08:00:00Z") }),
    make({
      title: "체육대회",
      isAllDay: true,
      start: new Date("2099-12-12T00:00:00Z"),
      end: new Date("2099-12-12T00:00:00Z"),
    }),
    // 앞뒤 날. UTC로 보면 12일에 걸치지만 한국 시간으로는 다른 날이다.
    make({ title: "전날 저녁 회의", start: new Date("2099-12-11T11:00:00Z"), end: new Date("2099-12-11T12:00:00Z") }),
    make({ title: "다음 날 아침 조회", start: new Date("2099-12-12T23:00:00Z"), end: new Date("2099-12-12T23:30:00Z") }),
    make({
      title: "다음 날 종일 행사",
      isAllDay: true,
      start: new Date("2099-12-13T00:00:00Z"),
      end: new Date("2099-12-13T00:00:00Z"),
    }),
    // 학교 일정이 아닌 것.
    make({ title: "개인 약속", scope: "personal", start: new Date("2099-12-12T05:00:00Z"), end: new Date("2099-12-12T06:00:00Z") }),
    make({ title: "다른 학교 행사", school: otherSchoolId, start: new Date("2099-12-12T05:00:00Z"), end: new Date("2099-12-12T06:00:00Z") }),
  ]);
}, 120000);

afterAll(async () => {
  await stopEvalMongo();
});

describe("get_calendar의 기간과 시각", () => {
  it("하루만 물으면 한국 시간 그날의 일정을 모두 돌려주고 앞뒤 날은 넣지 않는다", async () => {
    const result = await read({ start: "2099-12-12", end: "2099-12-12" });
    const titles = result.events.map((row) => row.title).sort();
    expect(titles).toEqual(["아침 조회", "체육대회", "학부모 상담"]);
    expect(result.count).toBe(3);
    expect(result.summary).toBe("학교 일정 3건");
  });

  it("시각은 한국 시간으로, 종일 일정은 날짜만 돌려준다", async () => {
    const result = await read({ start: "2099-12-12", end: "2099-12-12" });
    const byTitle = Object.fromEntries(result.events.map((row) => [row.title, row]));
    expect(byTitle["학부모 상담"]).toEqual({
      title: "학부모 상담",
      start: "2099-12-12 14:00",
      end: "2099-12-12 17:00",
    });
    expect(byTitle["아침 조회"].start).toBe("2099-12-12 08:00");
    expect(byTitle["체육대회"]).toEqual({
      title: "체육대회",
      start: "2099-12-12",
      end: "2099-12-12",
      allDay: true,
    });
    expect(JSON.stringify(result)).not.toMatch(/\d{2}:\d{2}:\d{2}\.\d{3}Z/);
  });

  it("여러 날을 물으면 첫날 0시부터 마지막 날 끝까지 본다", async () => {
    const result = await read({ start: "2099-12-11", end: "2099-12-13" });
    const titles = result.events.map((row) => row.title).sort();
    expect(titles).toEqual([
      "다음 날 아침 조회",
      "다음 날 종일 행사",
      "아침 조회",
      "전날 저녁 회의",
      "체육대회",
      "학부모 상담",
    ]);
  });

  it("전날만 물으면 한국 시간으로 다음 날인 일정은 넣지 않는다", async () => {
    const result = await read({ start: "2099-12-11", end: "2099-12-11" });
    expect(result.events.map((row) => row.title)).toEqual(["전날 저녁 회의"]);
  });

  it("읽을 수 없는 날짜와 거꾸로 된 기간은 맞는 모양을 알려 주고 조회하지 않는다", async () => {
    for (const args of [
      { start: "12월 12일", end: "2099-12-12" },
      { start: "2099-12-13", end: "2099-12-12" },
      { start: "2099-02-30", end: "2099-03-01" },
    ]) {
      const result = await read(args);
      expect(result.events).toEqual([]);
      expect(result.summary).toBe("날짜가 올바르지 않습니다.");
      expect(result.error).toContain("YYYY-MM-DD");
    }
  });

  it("92일을 넘는 기간은 받지 않고, 92일은 받는다", async () => {
    const tooLong = await read({ start: "2099-09-01", end: "2099-12-12" });
    expect(tooLong.summary).toBe("기간은 92일 이내여야 합니다.");
    const fits = await read({ start: "2099-09-12", end: "2099-12-12" });
    expect(fits.events.map((row) => row.title).sort()).toEqual(["아침 조회", "전날 저녁 회의", "체육대회", "학부모 상담"]);
  });
});

describe("get_my_calendar는 개인·수업·학교 일정을 시간순으로 합친다 (100건 테스트 A04·A12·A14·M02)", () => {
  it("교사는 학교 일정까지 한 번에 받고, 맨 앞이 가장 이른 일정이다", async () => {
    await CalendarEvent(EVAL_ACADEMY).create({
      title: "1교시 문학",
      isAllDay: false,
      scope: "personal",
      user: user._id,
      sourceType: "syllabus",
      start: new Date("2099-12-12T00:30:00Z"),
      end: new Date("2099-12-12T01:20:00Z"),
    });
    const result = await getTool("get_my_calendar").handler(ctx, { start: "2099-12-12", end: "2099-12-12" });
    const byTitle = Object.fromEntries(result.events.map((row) => [row.title, row]));
    expect(Object.keys(byTitle).sort()).toEqual(
      ["1교시 문학", "개인 약속", "아침 조회", "체육대회", "학부모 상담"].sort()
    );
    expect(byTitle["아침 조회"].kind).toBe("school");
    expect(byTitle["아침 조회"].id).toBeUndefined();
    expect(byTitle["1교시 문학"].kind).toBe("class");
    expect(byTitle["개인 약속"].kind).toBe("personal");
    expect(result.events[0].title).toBe("아침 조회");
    expect(result.summary).toBe("일정 5건(개인 1, 수업 1, 학교 3)");
    expect(byTitle["다른 학교 행사"]).toBeUndefined();
  });

  it("학생은 학교 일정 없이 본인 일정만 받는다", async () => {
    const studentCtx = {
      ...ctx,
      registration: { role: "student" },
      academy: { alterStudentModeEnabled: true },
    };
    const result = await getTool("get_my_calendar").handler(studentCtx, { start: "2099-12-12", end: "2099-12-12" });
    expect(result.events.map((row) => row.title)).toContain("개인 약속");
    expect(result.events.every((row) => row.kind !== "school")).toBe(true);
  });
});
