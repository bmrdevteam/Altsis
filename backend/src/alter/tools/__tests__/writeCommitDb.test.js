/**
 * 실제 저장 경로: 쓰기 도구의 commit → 화면 API(일정은 controllers/calendarEvents.js, 리마인더는
 * personalPlannerWrites) → Mongo. 저장된 시각(UTC), 종일 여부, 범위, 학교, 소유자, 반복, 미리 알림을 본다.
 * 일정 컨트롤러는 Redis 스케줄러 큐를 부르므로 큐는 기록만 하는 가짜로 바꾼다(테스트 환경엔 Redis가 없다).
 */
import mongoose from "mongoose";
import { CalendarEvent, Reminder } from "../../../models/index.js";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../eval/mongo.js";
import { getTool } from "../registry.js";
import { NO_CLASH } from "../lib/timeClash.js";

const mockQueueCalls = [];
jest.mock("../../../services/schedulerQueue.js", () => ({
  getNextRecurringInstance: () => null,
  registerEventNotification: async (academyId, event) => mockQueueCalls.push(["notification", String(event._id)]),
  removeEventNotification: async () => {},
  registerEventReminder: async (academyId, event) => mockQueueCalls.push(["reminder", String(event._id)]),
  removeEventReminder: async () => {},
  registerStandaloneReminder: async () => {},
  removeStandaloneReminder: async () => {},
  syncAllToRedis: async () => {},
}));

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
    // 남은 단계(옮기기)가 이 id로 고친다(#866).
    expect(done.saved).toEqual({ kind: "calendar_event", id: String(saved._id) });
  });

  it("같은 시각·같은 이름의 본인 일정이 있으면 카드에 알리고, 다른 시각이나 남의 일정은 알리지 않는다", async () => {
    const add = getTool("create_calendar_event");
    const args = { title: "교과 협의회", date: "2099-06-01", startTime: "10:00" };
    expect((await add.propose(ctx, args)).summary).not.toContain("이미 있습니다");
    await add.commit(ctx, args);
    expect((await add.propose(ctx, args)).summary).toContain("같은 시각에 같은 이름의 개인 일정이 이미 있습니다");
    expect((await add.propose(ctx, { ...args, title: " 교과  협의회 " })).summary).toContain("이미 있습니다");
    expect((await add.propose(ctx, { ...args, startTime: "11:00" })).summary).not.toContain("이미 있습니다");
    const other = { ...ctx, user: { ...user, _id: new mongoose.Types.ObjectId() } };
    expect((await add.propose(other, args)).summary).not.toContain("이미 있습니다");
    await add.commit(ctx, { title: "개교기념 행사", date: "2099-06-02" });
    expect((await add.propose(ctx, { title: "개교기념 행사", date: "2099-06-02" })).summary).toContain("이미 있습니다");
    const broken = { ...ctx, listPersonalEvents: async () => { throw new Error("down"); } };
    expect((await add.propose(broken, args)).summary).not.toContain("이미 있습니다");
    await CalendarEvent(EVAL_ACADEMY).deleteMany({ title: { $in: ["교과 협의회", "개교기념 행사"] } });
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

  it("반복·미리 알림 일정은 화면과 같은 모양으로 저장하고 알림 큐에 올린다", async () => {
    const add = getTool("create_calendar_event");
    const args = {
      title: "교과 협의",
      date: "2099-03-02",
      startTime: "16:00",
      repeat: { every: "week", days: ["월", "수"], until: "2099-03-31" },
      remindBefore: 30,
    };
    const card = await add.propose(ctx, args);
    expect(card.summary).toContain("매주 월·수");
    expect(card.summary).toContain("알림: 리마인더 30분 전");
    const done = await add.commit(ctx, card.input || args);
    expect(done.summary).toContain("추가했습니다");
    const saved = await CalendarEvent(EVAL_ACADEMY).findOne({ title: "교과 협의" }).lean();
    expect(saved.recurrence.type).toBe("weekly");
    expect(saved.recurrence.days).toEqual([1, 3]);
    expect(saved.recurrence.endDate.toISOString()).toBe("2099-03-31T14:59:59.999Z");
    expect(saved.reminder).toMatchObject({ enabled: true, minutesBefore: 30, useDefault: false });
    expect(mockQueueCalls).toContainEqual(["reminder", String(saved._id)]);
  });

  it("학교 일정은 학교 관리자만 만들고, 학교 알림은 켜지 않는다", async () => {
    const add = getTool("create_calendar_event");
    const member = await add.propose(ctx, { title: "학부모 총회", date: "2099-03-20", schoolEvent: true });
    expect(member.error).toBe("FORBIDDEN");
    const manager = { ...user, schools: [{ school: schoolId, schoolAuth: "manager" }] };
    const mctx = { ...ctx, user: manager };
    const card = await add.propose(mctx, { title: "학부모 총회", date: "2099-03-20", schoolEvent: true });
    expect(card.summary).toContain("학교 일정");
    await add.commit(mctx, { title: "학부모 총회", date: "2099-03-20", schoolEvent: true });
    const saved = await CalendarEvent(EVAL_ACADEMY).findOne({ title: "학부모 총회" }).lean();
    expect(saved.scope).toBe("school");
    expect(String(saved.school)).toBe(schoolId);
    expect(saved.notifySchool).toBe(false);
  });

  it("학교가 없으면 일정을 만들지 않는다", async () => {
    await expect(
      getTool("create_calendar_event").commit({ ...ctx, schoolId: "" }, { title: "무소속", date: "2099-05-02" })
    ).rejects.toThrow("학교를 찾을 수 없어");
    expect(await CalendarEvent(EVAL_ACADEMY).countDocuments({ title: "무소속" })).toBe(0);
  });

  describe("개인 일정 수정·삭제", () => {
    // 테스트마다 빈 개인 달력에서 시작한다. 앞 테스트가 옮겨 둔 일정이 남으면
    // 수정 카드의 일정 겹침 검사가 그 일정을 겹침으로 잡는다.
    beforeEach(async () => {
      await CalendarEvent(EVAL_ACADEMY).deleteMany({ scope: "personal", user: user._id });
    });

    const make = (extra = {}) =>
      CalendarEvent(EVAL_ACADEMY).create({
        title: "상담",
        start: new Date("2099-04-01T06:00:00Z"),
        end: new Date("2099-04-01T07:00:00Z"),
        isAllDay: false,
        scope: "personal",
        school: schoolId,
        user: user._id,
        ...extra,
      });

    it("날짜만 옮기면 한국 시간 시각은 그대로 둔다", async () => {
      const event = await make({ title: "옮길 상담" });
      const id = String(event._id);
      const card = await getTool("update_my_calendar_event").propose(ctx, { id, date: "2099-04-03" });
      expect(card.summary).toContain("4월 1일");
      expect(card.summary).toContain("4월 3일");
      const done = await getTool("update_my_calendar_event").commit(ctx, { id, date: "2099-04-03" });
      expect(done.summary).toContain("바꿨습니다");
      const saved = await CalendarEvent(EVAL_ACADEMY).findById(id).lean();
      expect(saved.start.toISOString()).toBe("2099-04-03T06:00:00.000Z");
      expect(saved.end.toISOString()).toBe("2099-04-03T07:00:00.000Z");
      expect(saved.title).toBe("옮길 상담");
    });

    it("카드에는 바뀌는 것만 적고, 날짜는 해와 요일까지 한 가지 모양으로 적는다", async () => {
      const event = await make({ title: "카드 상담" });
      const id = String(event._id);
      const update = getTool("update_my_calendar_event");
      const before = "개인 일정 「카드 상담」 (2099년 4월 1일 (수) 15:00 ~ 16:00)";
      // 제목만: 일시를 바꾼다고 적지 않는다.
      expect((await update.propose(ctx, { id, title: "학부모 상담" })).summary).toBe(
        `${before}의 제목을 「학부모 상담」으로 바꿉니다.`
      );
      // 날짜만: 제목은 적지 않는다.
      expect((await update.propose(ctx, { id, date: "2099-04-03" })).summary).toBe(
        `${before}의 일시를 2099년 4월 3일 (금) 15:00 ~ 16:00으로 바꿉니다.${NO_CLASH}`
      );
      // 둘 다, 종일로: 종일도 같은 모양의 날짜로 적는다.
      expect((await update.propose(ctx, { id, title: "종일 연수", allDay: true })).summary).toBe(
        `${before}의 제목을 「종일 연수」로, 일시를 2099년 4월 1일 (수) 종일로 바꿉니다.`
      );
      // 메모만.
      expect((await update.propose(ctx, { id, memo: "준비물 챙기기" })).summary).toBe(
        `${before}의 메모를 바꿉니다. 메모: 준비물 챙기기.`
      );
      // 지금과 같은 값만 주면 카드를 만들지 않는다.
      const same = await update.propose(ctx, { id, title: "카드 상담", startTime: "15:00" });
      expect(same.error).toBe("INVALID_INPUT");
      expect(same.summary).toBe("지금 일정과 같아 바꿀 내용이 없습니다.");
      expect(same.pin).toBeUndefined();

      const added = await getTool("create_calendar_event").propose(ctx, { title: "개교기념일", date: "2099-05-03" });
      expect(added.summary).toBe("개인 일정 「개교기념일」 (2099년 5월 3일 (일) 종일)을 추가합니다.");
      const timed = await getTool("create_calendar_event").propose(ctx, {
        title: "회의",
        date: "2099-05-03",
        startTime: "09:00",
        endTime: "10:30",
      });
      expect(timed.summary).toBe(`개인 일정 「회의」 (2099년 5월 3일 (일) 09:00 ~ 10:30)을 추가합니다.${NO_CLASH}`);
    });

    it("메모를 지우는 수정은 지운다고 카드에 적는다", async () => {
      const event = await make({ title: "메모 상담", description: "옛 메모" });
      const card = await getTool("update_my_calendar_event").propose(ctx, { id: String(event._id), memo: "" });
      expect(card.summary).toBe(
        "개인 일정 「메모 상담」 (2099년 4월 1일 (수) 15:00 ~ 16:00)의 메모를 바꿉니다. 메모는 지웁니다."
      );
    });

    it("시작 시각만 바꾸면 길이를 지키고, 종일로 바꾸면 그 날짜 UTC 자정에 둔다", async () => {
      const event = await make({ title: "길이 상담" });
      const id = String(event._id);
      await getTool("update_my_calendar_event").commit(ctx, { id, startTime: "09:30" });
      let saved = await CalendarEvent(EVAL_ACADEMY).findById(id).lean();
      expect(saved.start.toISOString()).toBe("2099-04-01T00:30:00.000Z");
      expect(saved.end.toISOString()).toBe("2099-04-01T01:30:00.000Z");
      await getTool("update_my_calendar_event").commit(ctx, { id, allDay: true, title: "종일 상담" });
      saved = await CalendarEvent(EVAL_ACADEMY).findById(id).lean();
      expect(saved.isAllDay).toBe(true);
      expect(saved.start.toISOString()).toBe("2099-04-01T00:00:00.000Z");
      expect(saved.title).toBe("종일 상담");
    });

    it("다른 사람 일정, 학교 일정, 동기화된 일정은 카드도 만들지 않고 바꾸지도 않는다", async () => {
      const others = await Promise.all([
        make({ title: "남의 일정", user: new mongoose.Types.ObjectId() }),
        make({ title: "학교 행사", scope: "school" }),
        make({ title: "수업 동기화", sourceType: "enrollment" }),
      ]);
      for (const event of others) {
        const id = String(event._id);
        const card = await getTool("update_my_calendar_event").propose(ctx, { id, title: "바꿈" });
        expect(card.error).toBe("NOT_FOUND");
        await expect(getTool("update_my_calendar_event").commit(ctx, { id, title: "바꿈" })).rejects.toThrow();
        await expect(getTool("delete_my_calendar_event").commit(ctx, { id })).rejects.toThrow();
        const saved = await CalendarEvent(EVAL_ACADEMY).findById(id).lean();
        expect(saved.title).toBe(event.title);
      }
    });

    it("반복 일정은 반복 전체를 고치고, 지울 때도 반복 전체라고 카드에 적는다", async () => {
      const event = await make({
        title: "매주 회의",
        recurrence: { type: "weekly", days: [3], endDate: new Date("2099-06-30T14:59:59.999Z") },
      });
      const id = String(event._id);
      const card = await getTool("update_my_calendar_event").propose(ctx, { id, startTime: "10:00" });
      expect(card.summary).toContain("반복 전체가 바뀝니다");
      expect(card.summary).toContain("매주 수");
      await getTool("update_my_calendar_event").commit(ctx, { id, startTime: "10:00" }, { pin: card.pin });
      const saved = await CalendarEvent(EVAL_ACADEMY).findById(id).lean();
      expect(saved.start.toISOString()).toBe("2099-04-01T01:00:00.000Z");
      expect(saved.recurrence.type).toBe("weekly");
      expect(saved.recurrence.days).toEqual([3]);
      // 날짜를 주면 한 번만 옮기는 것으로 오해할 수 있어 받지 않는다.
      const one = await getTool("update_my_calendar_event").propose(ctx, { id, date: "2099-04-08" });
      expect(one.error).toBe("INVALID_INPUT");
      const del = await getTool("delete_my_calendar_event").propose(ctx, { id });
      expect(del.summary).toContain("개인 반복 일정 전체 「매주 회의」");
      await getTool("delete_my_calendar_event").commit(ctx, { id }, { pin: del.pin });
      expect(await CalendarEvent(EVAL_ACADEMY).countDocuments({ _id: id })).toBe(0);
    });

    it("학교 관리자는 이 학교의 학교 일정을 고칠 수 있고, 학교 알림은 켜지 않는다", async () => {
      const manager = { ...user, schools: [{ school: schoolId, schoolAuth: "manager" }] };
      const mctx = { ...ctx, user: manager };
      const event = await make({ title: "학교 체육대회", scope: "school", user: new mongoose.Types.ObjectId() });
      const id = String(event._id);
      const card = await getTool("update_my_calendar_event").propose(mctx, { id, title: "봄 체육대회" });
      expect(card.summary).toContain("학교 일정 「학교 체육대회」");
      await getTool("update_my_calendar_event").commit(mctx, { id, title: "봄 체육대회" }, { pin: card.pin });
      const saved = await CalendarEvent(EVAL_ACADEMY).findById(id).lean();
      expect(saved.title).toBe("봄 체육대회");
      expect(saved.notifySchool).toBe(false);
      // 다른 학교의 학교 일정은 관리자라도 다루지 않는다.
      const elsewhere = await make({ title: "남의 학교 행사", scope: "school", school: String(new mongoose.Types.ObjectId()) });
      expect((await getTool("update_my_calendar_event").propose(mctx, { id: String(elsewhere._id), title: "x" })).error).toBe(
        "NOT_FOUND"
      );
    });

    it("바꿀 값이 없거나 끝이 시작보다 이르면 저장하지 않는다", async () => {
      const event = await make({ title: "검증 상담" });
      const id = String(event._id);
      expect((await getTool("update_my_calendar_event").propose(ctx, { id })).summary).toBe("바꿀 내용이 없습니다.");
      const bad = await getTool("update_my_calendar_event").propose(ctx, { id, startTime: "15:00", endTime: "14:00" });
      expect(bad.error).toBe("INVALID_INPUT");
    });

    it("get_my_calendar는 본인 개인 일정만 id와 함께 보여 주고 동기화 일정에 표시를 단다", async () => {
      const mine = await make({ title: "내 목록 일정", start: new Date("2099-06-01T01:00:00Z"), end: new Date("2099-06-01T02:00:00Z") });
      await make({ title: "남 목록 일정", user: new mongoose.Types.ObjectId(), start: new Date("2099-06-01T01:00:00Z"), end: new Date("2099-06-01T02:00:00Z") });
      await make({ title: "동기화 목록 일정", sourceType: "syllabus", start: new Date("2099-06-02T01:00:00Z"), end: new Date("2099-06-02T02:00:00Z") });
      const tool = getTool("get_my_calendar");
      const result = await tool.handler(
        { ...ctx, registration: { role: "teacher" }, school: { _id: schoolId } },
        { start: "2099-05-31", end: "2099-06-05" }
      );
      const titles = result.events.map((row) => row.title);
      expect(titles).toEqual(["내 목록 일정", "동기화 목록 일정"]);
      expect(result.events[0].id).toBe(String(mine._id));
      expect(result.events[0].synced).toBeUndefined();
      expect(result.events[1].synced).toBe(true);
    });

    it("여러 날·자정을 넘는 일정은 제목만 바꿔도 길이를 지키고, 카드에 끝 날짜를 적는다", async () => {
      const multi = await make({
        title: "수련회",
        start: new Date("2099-07-10T00:00:00Z"),
        end: new Date("2099-07-12T03:00:00Z"),
      });
      const id = String(multi._id);
      const card = await getTool("update_my_calendar_event").propose(ctx, { id, title: "1학년 수련회" });
      expect(card.summary).toContain("7월 12일");
      await getTool("update_my_calendar_event").commit(ctx, { id, title: "1학년 수련회" });
      const saved = await CalendarEvent(EVAL_ACADEMY).findById(id).lean();
      expect(saved.end.toISOString()).toBe("2099-07-12T03:00:00.000Z");

      const night = await make({
        title: "야간 관측",
        start: new Date("2099-07-20T13:00:00Z"),
        end: new Date("2099-07-20T17:00:00Z"),
      });
      const done = await getTool("update_my_calendar_event").commit(ctx, { id: String(night._id), date: "2099-07-21" });
      expect(done.summary).toContain("바꿨습니다");
      const moved = await CalendarEvent(EVAL_ACADEMY).findById(night._id).lean();
      expect(moved.start.toISOString()).toBe("2099-07-21T13:00:00.000Z");
      expect(moved.end.toISOString()).toBe("2099-07-21T17:00:00.000Z");
    });

    it("카드를 만든 뒤 일정이 바뀌면 카드와 다른 값을 저장하지 않는다", async () => {
      const event = await make({ title: "바뀔 상담" });
      const id = String(event._id);
      const card = await getTool("update_my_calendar_event").propose(ctx, { id, startTime: "16:00" });
      expect(card.pin).toBeTruthy();
      await CalendarEvent(EVAL_ACADEMY).updateOne({ _id: id }, { end: new Date("2099-04-01T09:00:00Z") });
      await expect(
        getTool("update_my_calendar_event").commit(ctx, { id, startTime: "16:00" }, { pin: card.pin })
      ).rejects.toThrow("카드를 만든 뒤 일정이 바뀌었습니다");
      const del = await getTool("delete_my_calendar_event").propose(ctx, { id });
      await CalendarEvent(EVAL_ACADEMY).updateOne({ _id: id }, { title: "또 바뀜" });
      await expect(getTool("delete_my_calendar_event").commit(ctx, { id }, { pin: del.pin })).rejects.toThrow(
        "카드를 만든 뒤"
      );
      expect(await CalendarEvent(EVAL_ACADEMY).countDocuments({ _id: id })).toBe(1);
    });

    it("get_my_calendar는 날짜만 받으면 한국 시간 하루 전체를 보고 한국 시간으로 돌려준다", async () => {
      await make({ title: "오전 회의", start: new Date("2099-08-03T01:00:00Z"), end: new Date("2099-08-03T02:00:00Z") });
      const result = await getTool("get_my_calendar").handler(
        { ...ctx, registration: { role: "teacher" }, school: { _id: schoolId } },
        { start: "2099-08-03", end: "2099-08-03" }
      );
      const row = result.events.find((item) => item.title === "오전 회의");
      expect(row.start).toBe("2099-08-03 10:00");
      expect(row.end).toBe("2099-08-03 11:00");
    });
  });
});

describe("저장 뒤 다시 읽기(#879)", () => {
  it("일정을 만들고 고치고 지운 뒤 저장소에서 다시 읽어 요청대로인지 본다", async () => {
    const add = getTool("create_calendar_event");
    const input = { title: "다시 읽기 확인", date: "2099-09-01", startTime: "14:00" };
    const made = await add.commit(ctx, input);
    expect(await add.verify(ctx, input, made)).toEqual({ ok: true });
    const id = made.saved.id;
    // 저장 뒤 누가 바꿨으면 요청과 다르다고 본다.
    await CalendarEvent(EVAL_ACADEMY).updateOne({ _id: id }, { $set: { title: "다른 제목" } });
    expect((await add.verify(ctx, input, made)).ok).toBe(false);
    await CalendarEvent(EVAL_ACADEMY).updateOne({ _id: id }, { $set: { title: "다시 읽기 확인" } });

    const edit = getTool("update_my_calendar_event");
    const changed = await edit.commit(ctx, { id, startTime: "15:00" });
    expect(await edit.verify(ctx, { id, startTime: "15:00" }, changed)).toEqual({ ok: true });

    const remove = getTool("delete_my_calendar_event");
    await remove.commit(ctx, { id });
    expect(await remove.verify(ctx, { id })).toEqual({ ok: true });
    expect((await add.verify(ctx, input, made)).ok).toBe(false);
  });

  it("리마인더는 만든 id로 다시 읽어 제목과 시각을 본다", async () => {
    const tool = getTool("create_reminder");
    const input = { title: "다시 읽기 리마인더", date: "2099-09-02", time: "08:00" };
    const done = await tool.commit(ctx, input);
    expect(done.saved.kind).toBe("reminder");
    expect(await tool.verify(ctx, input, done)).toEqual({ ok: true });
    await Reminder(EVAL_ACADEMY).deleteOne({ _id: done.saved.id });
    expect((await tool.verify(ctx, input, done)).ok).toBe(false);
  });
});
