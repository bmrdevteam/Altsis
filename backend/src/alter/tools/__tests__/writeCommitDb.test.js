/**
 * 실제 저장 경로: 쓰기 도구의 commit → personalPlannerWrites → Mongo.
 * 저장된 시각(UTC), 종일 여부, 범위, 학교, 소유자를 본다.
 */
import mongoose from "mongoose";
import { CalendarEvent, Reminder } from "../../../models/index.js";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../eval/mongo.js";
import { getTool } from "../registry.js";

const user = { _id: new mongoose.Types.ObjectId(), auth: "member", userId: "t1", userName: "김교사" };
const schoolId = String(new mongoose.Types.ObjectId());
const ctx = { academyId: EVAL_ACADEMY, user, schoolId, mode: "chat" };

beforeAll(async () => {
  await startEvalMongo();
}, 120000);

afterAll(async () => {
  await stopEvalMongo();
});

describe("쓰기 도구의 실제 저장", () => {
  it("시각이 있는 일정은 한국 시간을 UTC로 바꿔 본인 개인 일정으로 저장한다", async () => {
    const done = await getTool("create_calendar_event").commit(ctx, {
      title: "학부모 상담",
      date: "2099-03-02",
      startTime: "15:00",
      endTime: "16:30",
      memo: "3층",
    });
    expect(done.summary).toContain("추가했습니다");
    const saved = await CalendarEvent(EVAL_ACADEMY).findOne({ title: "학부모 상담" }).lean();
    expect(saved.start.toISOString()).toBe("2099-03-02T06:00:00.000Z");
    expect(saved.end.toISOString()).toBe("2099-03-02T07:30:00.000Z");
    expect(saved.isAllDay).toBe(false);
    expect(saved.scope).toBe("personal");
    expect(String(saved.user)).toBe(String(user._id));
    expect(String(saved.school)).toBe(schoolId);
    expect(saved.description).toBe("3층");
  });

  it("시각이 없는 일정은 캘린더 화면처럼 그 날짜의 UTC 자정에 종일로 저장한다", async () => {
    await getTool("create_calendar_event").commit(ctx, { title: "체험학습", date: "2099-05-01" });
    const saved = await CalendarEvent(EVAL_ACADEMY).findOne({ title: "체험학습" }).lean();
    expect(saved.isAllDay).toBe(true);
    expect(saved.start.toISOString()).toBe("2099-05-01T00:00:00.000Z");
    expect(saved.end.toISOString()).toBe("2099-05-01T00:00:00.000Z");
  });

  it("리마인더는 본인 계정으로 저장한다", async () => {
    await getTool("create_reminder").commit(ctx, { title: "출석 확인", date: "2099-01-05", time: "08:00" });
    const saved = await Reminder(EVAL_ACADEMY).findOne({ title: "출석 확인" }).lean();
    expect(saved.reminderTime.toISOString()).toBe("2099-01-04T23:00:00.000Z");
    expect(String(saved.user)).toBe(String(user._id));
    expect(saved.userName).toBe("김교사");
    expect(saved.completed).toBe(false);
  });

  it("학교가 없으면 일정을 만들지 않는다", async () => {
    await expect(
      getTool("create_calendar_event").commit({ ...ctx, schoolId: "" }, { title: "무소속", date: "2099-05-02" })
    ).rejects.toThrow("학교를 찾을 수 없어");
    expect(await CalendarEvent(EVAL_ACADEMY).countDocuments({ title: "무소속" })).toBe(0);
  });
});
