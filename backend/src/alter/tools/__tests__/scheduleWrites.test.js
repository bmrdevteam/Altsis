/**
 * 일정 쓰기를 화면 폼만큼 넓힌 것(2026-12-12): 여러 날·반복·미리 알림·캘린더·학교 일정, 반복·학교 일정 고치기.
 * 저장(컨트롤러 호출)은 Mongo 시험(writeCommitDb)이 보고, 여기서는 카드와 저장 값 계산을 본다.
 */
import { expectCardSaid } from "./helpers/cardSaid.js";
import { getTool } from "../registry.js";
import { plan } from "../defs/createCalendarEvent.tool.js";
import { planRepeat, repeatLabel } from "../lib/eventRepeat.js";
import { eventPin, planEventUpdate } from "../lib/personalEventPlan.js";
import { pickCalendar } from "../lib/eventAccess.js";
import { writableEventScope } from "../../policy/calendarAccess.js";
import { boardWorkFamilies } from "../../routing/rules/intent.js";
import { recurrenceSpans } from "../../../utils/calendarRecurrence.js";

const SCHOOL = "64b000000000000000000001";
const teacher = { _id: "64b0000000000000000000aa", auth: "member", schools: [{ school: SCHOOL, schoolAuth: "member" }] };
const manager = { _id: "64b0000000000000000000bb", auth: "member", schools: [{ school: SCHOOL, schoolAuth: "manager" }] };
const baseCtx = (user, extra = {}) => ({
  academyId: "test",
  user,
  schoolId: SCHOOL,
  mode: "chat",
  listPersonalEvents: async () => [],
  listSchoolEvents: async () => [],
  loadSeasonEnd: async () => "2027-02-26",
  listUserCalendars: async (query) =>
    query.scope === "school"
      ? [{ _id: "c-school", name: "학사 일정" }]
      : [
          { _id: "c-1", name: "업무" },
          { _id: "c-2", name: "개인 약속" },
        ],
  ...extra,
});
const propose = (ctx, input) => getTool("create_calendar_event").propose(ctx, input);

describe("반복 계산", () => {
  it("매주 요일을 고르고, 첫 날짜가 그 요일이 아니면 다음 맞는 날로 옮긴다", () => {
    // 2026-12-12는 토요일. 매주 화·목이면 첫 회차는 12월 15일(화).
    const rule = planRepeat({ every: "week", days: ["목", "화"] }, "2026-12-12", "2027-02-26");
    expect(rule.first).toBe("2026-12-15");
    expect(rule.moved).toBe(true);
    expect(rule.recurrence.type).toBe("weekly");
    expect(rule.recurrence.days).toEqual([2, 4]);
    expect(rule.until).toBe("2027-02-26");
  });

  it("매주인데 요일이 없으면 첫 날짜의 요일 하나(화면과 같다)", () => {
    const rule = planRepeat({ every: "week" }, "2026-12-14", "");
    expect(rule.recurrence.days).toEqual([1]);
    expect(rule.until).toBe("");
    expect(rule.recurrence.endDate).toBeUndefined();
  });

  it("끝 날짜는 그날 한국 시간 끝까지라 매일 반복도 끝 날짜 당일 회차가 들어간다", () => {
    const rule = planRepeat({ every: "day", until: "2026-12-18" }, "2026-12-14");
    const spans = recurrenceSpans(
      { start: new Date("2026-12-14T06:00:00Z"), end: new Date("2026-12-14T07:00:00Z"), recurrence: rule.recurrence },
      new Date("2026-12-01T00:00:00Z"),
      new Date("2026-12-31T00:00:00Z")
    );
    expect(spans).toHaveLength(5);
    expect(spans.at(-1).start.toISOString()).toBe("2026-12-18T06:00:00.000Z");
  });

  it("끝 날짜가 첫 날보다 이르면 받지 않는다", () => {
    expect(planRepeat({ every: "day", until: "2026-12-01" }, "2026-12-14").error).toBe("INVALID_INPUT");
  });

  it("반복은 한 가지 말로 적는다(화면이 저장한 UTC 자정 끝 날짜도 같은 날로)", () => {
    const start = new Date("2026-12-14T00:00:00Z");
    expect(repeatLabel({ type: "weekly", days: [3, 1], endDate: new Date("2027-02-26T00:00:00Z") }, start)).toBe(
      "매주 월·수, 2027년 2월 26일 (금)까지"
    );
    expect(repeatLabel({ type: "monthly", days: [] }, new Date("2026-12-15T01:00:00Z"))).toBe("매달 15일, 끝 날짜 없음");
    expect(repeatLabel({ type: "none" }, start)).toBe("");
  });
});

describe("일정 추가 카드", () => {
  it("여러 날 종일 일정은 첫날과 마지막 날을 적는다", async () => {
    const card = await propose(baseCtx(teacher), { title: "수련회", date: "2026-12-16", endDate: "2026-12-18" });
    expect(card.summary).toContain("2026년 12월 16일 (수) ~ 2026년 12월 18일 (금) 종일");
    const saved = plan({ title: "수련회", date: "2026-12-16", endDate: "2026-12-18" });
    expect(saved.start.toISOString()).toBe("2026-12-16T00:00:00.000Z");
    expect(saved.end.toISOString()).toBe("2026-12-18T00:00:00.000Z");
  });

  it("반복 일정은 끝 날짜를 말하지 않으면 학기 끝으로 채우고 카드와 입력이 같은 값을 쓴다", async () => {
    const card = await propose(baseCtx(teacher), {
      title: "교과 협의회",
      date: "2026-12-12",
      startTime: "15:00",
      endTime: "16:00",
      repeat: { every: "week", days: ["화"] },
    });
    expect(card.error).toBeUndefined();
    expect(card.input.date).toBe("2026-12-15");
    expect(card.input.repeat.until).toBe("2027-02-26");
    expect(card.summary).toContain("2026년 12월 15일 (화) 15:00 ~ 16:00, 매주 화, 2027년 2월 26일 (금)까지");
    expect(card.followUp).toContain("학기 끝(2027-02-26)");
    expect(card.followUp).toContain("2026-12-15");
    // 누를 때는 채운 입력 그대로 계산한다(학기 끝을 다시 읽지 않는다).
    const saved = plan(card.input);
    expect(saved.recurrence).toMatchObject({ type: "weekly", days: [2] });
    expect(saved.start.toISOString()).toBe("2026-12-15T06:00:00.000Z");
  });

  it("카드는 저장할 회차 중 주말만 알려 준다(반복 끝나는 날은 회차가 아니다)", async () => {
    const card = await propose(baseCtx(teacher), {
      title: "과학실 정리",
      date: "2026-12-14",
      startTime: "16:00",
      endTime: "16:30",
      repeat: { every: "week", days: ["월"], until: "2027-01-31" },
    });
    expect(card.summary).toContain("2027년 1월 31일 (일)까지");
    expect(card.weekendDays).toEqual([]);
    const sat = await propose(baseCtx(teacher), { title: "체험학습", date: "2026-12-19" });
    expect(sat.weekendDays.map((d) => d.label)).toEqual(["12월 19일(토)"]);
  });

  it("반복과 여러 날을 함께 주면 받지 않는다", async () => {
    const card = await propose(baseCtx(teacher), { title: "x", date: "2026-12-14", endDate: "2026-12-15", repeat: { every: "week" } });
    expect(card.error).toBe("INVALID_INPUT");
  });

  it("미리 알림과 캘린더를 카드에 적고, 없는 캘린더는 고를 수 있는 이름을 돌려준다", async () => {
    const card = await propose(baseCtx(teacher), {
      title: "학부모 상담",
      date: "2026-12-15",
      startTime: "15:00",
      remindBefore: 30,
      calendar: "업무",
    });
    expect(card.summary).toContain("알림: 리마인더 30분 전.");
    expect(card.summary).toContain("「업무」 캘린더에 넣습니다.");
    expect(plan({ title: "a", date: "2026-12-15", startTime: "15:00", remindBefore: 1440 }).extras).toBe(" 알림: 리마인더 1일 전.");
    const missing = await propose(baseCtx(teacher), { title: "a", date: "2026-12-15", calendar: "동아리" });
    expect(missing.error).toBe("NOT_FOUND");
    expect(missing.summary).toContain("「업무」, 「개인 약속」");
  });

  it("학교 일정은 학교 관리자만, 학교 알림은 보내지 않는다고 카드에 적는다", async () => {
    const denied = await propose(baseCtx(teacher), { title: "개교기념일", date: "2027-03-02", schoolEvent: true });
    expect(denied.error).toBe("FORBIDDEN");
    const card = await propose(baseCtx(manager), { title: "개교기념일", date: "2027-03-02", schoolEvent: true, calendar: "학사" });
    expect(card.error).toBeUndefined();
    expect(card.summary).toMatch(/^학교 일정 「개교기념일」/);
    expect(card.summary).toContain("학교 전체 알림은 보내지 않습니다");
    expect(card.summary).toContain("「학사 일정」 캘린더");
  });

  it("요청이 학교 일정을 말하지 않았으면 학교 일정으로 넣지 않는다", async () => {
    const asked = { ...baseCtx(manager), userMessage: "매주 화요일 4시에 과학실 정리 일정 넣어 줘" };
    const card = await propose(asked, { title: "과학실 정리", date: "2027-03-02", schoolEvent: true });
    expect(card.summary).toMatch(/^개인 일정/);
    // 카드가 개인 일정이면 저장도 개인 일정이다(#866 재검증: 카드 「개인 일정」, 저장은 학교 일정).
    expect(card.input).toEqual({ title: "과학실 정리", date: "2027-03-02" });
    const plain = await propose(baseCtx(manager), { title: "과학실 정리", date: "2027-03-02" });
    expect(plain.input).toBeUndefined();
    const school = { ...baseCtx(manager), userMessage: "3월 2일 개교기념일을 학교 일정으로 넣어 줘" };
    const ok = await propose(school, { title: "개교기념일", date: "2027-03-02", schoolEvent: true, calendar: "학사" });
    expect(ok.summary).toMatch(/^학교 일정/);
  });

  it("카드는 일정명·일시·메모를 표 항목으로 따로 보이고 겹침 같은 사실은 표 아래에 둔다 (#706)", async () => {
    const card = await propose(baseCtx(teacher), {
      title: "Alter 자동화 테스트 일정",
      date: "2099-12-16",
      startTime: "16:00",
      endTime: "17:00",
      memo: "장소: 교무실",
      remindBefore: 30,
      calendar: "업무",
    });
    expect(card.card.fields).toEqual([
      { label: "구분", value: "개인 일정", i18n: { value: { key: "say.value.personalEvent", params: {} } } }, // 값의 종류(다른 언어 화면용)
      { label: "일정명", value: "Alter 자동화 테스트 일정" },
      // 날짜 글은 그대로이고, 다른 언어 화면이 그릴 날짜 값(ISO)이 옆에 실린다
      { label: "일시", value: "2099년 12월 16일 (수) 16:00 ~ 17:00", i18n: { value: { key: "say.value.timeRange", params: { at: "2099-12-16T07:00:00.000Z", until: "2099-12-16T08:00:00.000Z" } } } },
      { label: "알림", value: "리마인더 30분 전", i18n: { value: { key: "say.value.remind30", params: {} } } }, // 화면 선택지 값의 종류
      { label: "캘린더", value: "업무" },
      { label: "메모", value: "장소: 교무실" },
    ]);
    expect(card.card.note).not.toContain("메모");
  });

  it("예전 입력(하루 일정)은 예전과 같은 카드를 만든다", async () => {
    const card = await propose(baseCtx(teacher), { title: "학부모 상담", date: "2099-03-02", startTime: "15:00", endTime: "16:00" });
    expect(card.summary).toMatch(/^개인 일정 「학부모 상담」 \(2099년 3월 2일 \(월\) 15:00 ~ 16:00\)을 추가합니다\./);
    expect(card.input).toBeUndefined();
  });
});

describe("일정 알림은 화면의 두 알림과 같은 값으로 저장한다(#769)", () => {
  const at = { title: "교무 회의", date: "2099-12-22", startTime: "15:00", endTime: "16:00" };

  it("시작 알림(0)은 일정 시작 알림을 켜고 리마인더는 켜지 않는다", async () => {
    const next = plan({ ...at, remindBefore: 0 });
    expect(next.scheduleStart).toEqual({ enabled: true });
    expect(next.reminder).toEqual({ enabled: false });
    const card = await propose(baseCtx(teacher), { ...at, remindBefore: 0 });
    expect(card.card.fields).toContainEqual({ label: "알림", value: "일정 시작 알림(시작 시각)", i18n: { value: { key: "say.value.alertStart", params: {} } } });
  });

  it("리마인더는 화면 선택지(15·30·60·1440분)만 받고, 다른 분은 고를 수 있는 값을 돌려준다", () => {
    expect(plan({ ...at, remindBefore: 60 }).reminder).toEqual({ enabled: true, minutesBefore: 60, useDefault: false });
    expect(plan({ ...at, remindBefore: 60 }).scheduleStart).toEqual({ enabled: false });
    const odd = plan({ ...at, remindBefore: 20 });
    expect(odd.error).toBe("INVALID_INPUT");
    expect(odd.summary).toContain("15분·30분·1시간(60)·1일(1440)");
  });

  it("종일 일정에는 알림이 울리지 않으므로 받지 않는다", () => {
    const allDay = plan({ title: "체험학습", date: "2099-12-22", remindBefore: 0 });
    expect(allDay.error).toBe("INVALID_INPUT");
    expect(allDay.summary).toContain("종일 일정");
  });

  it("고치기에서도 알림을 바꾸고, 카드는 바꾸기 전 알림과 함께 보인다", () => {
    const event = {
      title: "회의 B",
      start: new Date("2099-12-22T06:00:00Z"),
      end: new Date("2099-12-22T07:00:00Z"),
      isAllDay: false,
      reminder: { enabled: true, useDefault: true },
    };
    const next = planEventUpdate(event, { remindBefore: 30 });
    expect(next.patch.reminder).toEqual({ enabled: true, minutesBefore: 30, useDefault: false });
    expect(next.alertBefore).toBe("리마인더 기본 설정(15분 전)");
    expect(next.alertAfter).toBe("리마인더 30분 전");
    const off = planEventUpdate(event, { remindBefore: -1 });
    expect(off.patch.reminder).toEqual({ enabled: false });
    expect(off.patch.scheduleStart).toEqual({ enabled: false });
    expect(planEventUpdate(event, { title: "회의 C" }).patch.reminder).toBeUndefined();
  });
});

describe("캘린더 이름 고르기", () => {
  const rows = [
    { _id: "1", name: "업무" },
    { _id: "2", name: "업무 협의" },
  ];
  it("같은 이름이 먼저, 둘 이상이 걸리면 묻게 한다", () => {
    expect(pickCalendar(rows, "업무")._id).toBe("1");
    expect(pickCalendar(rows, "협의")._id).toBe("2");
    expect(pickCalendar([...rows, { _id: "3", name: "업무협의방" }], "협의").error).toBe("AMBIGUOUS");
  });

  it("「개인 일정」·「내 캘린더」는 일정 종류라 같은 이름이 없으면 기본 캘린더로 (#723)", () => {
    expect(pickCalendar(rows, "개인 일정")).toBeNull();
    expect(pickCalendar(rows, "내 캘린더")).toBeNull();
    expect(pickCalendar(rows, "개인")).toBeNull();
    expect(pickCalendar([...rows, { _id: "9", name: "개인" }], "개인")._id).toBe("9");
    expect(pickCalendar(rows, "학원").error).toBe("NOT_FOUND");
  });

  it("개인 일정이라고 말해도 실패 없이 카드가 나온다 (#723)", async () => {
    const card = await propose(baseCtx(teacher), {
      title: "갱신 테스트 A",
      date: "2099-03-02",
      startTime: "20:00",
      endTime: "21:00",
      calendar: "개인",
    });
    expect(card.error).toBeUndefined();
    expect(card.summary).toMatch(/^개인 일정 「갱신 테스트 A」/);
    expect(card.summary).not.toMatch(/분류 없이/);
  });

  it("분류를 하나도 만들지 않았으면 말한 분류 대신 분류 없이 넣는다고 카드에 적는다", async () => {
    const card = await propose(baseCtx(teacher, { listUserCalendars: async () => [] }), {
      title: "회의",
      date: "2099-03-02",
      calendar: "업무",
    });
    expect(card.error).toBeUndefined();
    expect(card.summary).toContain("「업무」 분류가 없어 분류 없이 넣습니다.");
  });
});

describe("고칠 수 있는 일정", () => {
  const personal = { scope: "personal", user: teacher._id, school: SCHOOL };
  it("본인 개인 일정, 학교 관리자의 학교 일정만. 동기화·지운 일정·남의 일정·다른 학교는 아니다", () => {
    expect(writableEventScope(personal, teacher, SCHOOL)).toBe("personal");
    expect(writableEventScope({ ...personal, sourceType: "enrollment" }, teacher, SCHOOL)).toBeNull();
    expect(writableEventScope({ ...personal, dismissed: true }, teacher, SCHOOL)).toBeNull();
    expect(writableEventScope(personal, manager, SCHOOL)).toBeNull();
    const school = { scope: "school", school: SCHOOL, user: manager._id };
    expect(writableEventScope(school, manager, SCHOOL)).toBe("school");
    expect(writableEventScope(school, teacher, SCHOOL)).toBeNull();
    expect(writableEventScope(school, manager, "64b000000000000000000002")).toBeNull();
  });
});

describe("반복 일정 고치기", () => {
  const series = {
    title: "주간 회의",
    start: new Date("2026-12-14T00:00:00Z"), // 한국 9시, 월요일
    end: new Date("2026-12-14T01:00:00Z"),
    isAllDay: false,
    description: "",
    recurrence: { type: "weekly", days: [1], endDate: new Date("2027-02-26T00:00:00Z") },
  };

  it("시각을 바꾸면 반복 전체가 옮겨지고 반복은 그대로 둔다", () => {
    const next = planEventUpdate(series, { startTime: "10:00" });
    expect(next.patch.start.toISOString()).toBe("2026-12-14T01:00:00.000Z");
    expect(next.patch.recurrence).toBeUndefined();
    expect(next.after).toContain("매주 월, 2027년 2월 26일 (금)까지");
  });

  it("반복 일정에 date만 주면 반복 전체인지 한 회차인지 갈라지지 않아 occurrence를 쓰라고 돌려보낸다", () => {
    expect(planEventUpdate(series, { date: "2026-12-21" }).summary).toContain("occurrence");
  });

  it("요일을 바꾸면 첫 회차를 그 요일로 옮긴다", () => {
    const next = planEventUpdate(series, { repeat: { every: "week", days: ["수"], until: "2027-02-26" } });
    expect(next.patch.start.toISOString()).toBe("2026-12-16T00:00:00.000Z");
    expect(next.patch.recurrence.days).toEqual([3]);
    expect(next.after).toContain("매주 수");
  });

  it("반복이 바뀌면 카드 고정값(pin)도 달라진다. 반복 아닌 일정의 pin은 예전 모양 그대로다", () => {
    expect(eventPin(series)).not.toBe(eventPin({ ...series, recurrence: { ...series.recurrence, days: [2] } }));
    const single = { ...series, recurrence: { type: "none" } };
    expect(JSON.parse(eventPin(single))).toHaveLength(5);
  });
});

describe("일정 갈래", () => {
  it("일정 말과 캘린더 화면에서 일정 쓰기 도구를 싣고, 보드 화면에서는 싣지 않는다", () => {
    for (const message of ["내일 3시에 학부모 상담 넣어 줘", "매주 화요일 방과 후 동아리 잡아 줘", "치과 예약 추가", "12월 16일부터 18일까지 수련회"]) {
      expect(boardWorkFamilies({ message })).toContain("schedule");
    }
    expect(boardWorkFamilies({ message: "이거 고쳐 줘", pageContext: { pageType: "calendar" } })).toEqual(["schedule"]);
    expect(boardWorkFamilies({ message: "문항 하나 더", pageContext: { pageType: "board" } })).not.toContain("schedule");
    expect(boardWorkFamilies({ message: "광합성 퀴즈 만들어 줘" })).not.toContain("schedule");
  });
});

describe("반복 일정의 한 회차만(#762)", () => {
  const EVENT_ID = "64b0000000000000000000e1";
  const series = {
    _id: EVENT_ID,
    title: "주간 회의",
    scope: "personal",
    user: teacher._id,
    school: SCHOOL,
    sourceType: "manual",
    start: new Date("2026-12-09T00:00:00Z"), // 한국 12월 9일(수) 9시
    end: new Date("2026-12-09T00:30:00Z"),
    isAllDay: false,
    description: "",
    recurrence: { type: "weekly", days: [3], endDate: new Date("2027-02-26T00:00:00Z") },
  };
  const ctx = (event = series) =>
    baseCtx(teacher, { loadCalendarEvent: async (id) => (String(id) === EVENT_ID ? event : null) });

  it("그 회차만 옮기는 카드: 원래 회차는 빠지고 다른 회차는 그대로라고 적는다", async () => {
    const out = await getTool("update_my_calendar_event").propose(ctx(), {
      id: EVENT_ID,
      occurrence: "2026-12-23",
      startTime: "10:00",
      endTime: "10:30",
    });
    expect(out.error).toBeUndefined();
    expect(out.summary).toContain("12월 23일");
    expectCardSaid(out, "update_my_calendar_event");
    expect(out.summary).toContain("회차만");
    expect(out.summary).toContain("다른 회차는 그대로");
    const when = out.card.fields.find((f) => f.label === "일시");
    expect(when.before).toContain("09:00");
    expect(when.value).toContain("10:00 ~ 10:30");
    expect(out.card.note).toContain("이 회차는 빠지고");
  });

  it("그날 회차가 없으면 돌려보낸다", async () => {
    const out = await getTool("update_my_calendar_event").propose(ctx(), { id: EVENT_ID, occurrence: "2026-12-22", startTime: "10:00" });
    expect(out.error).toBe("INVALID_INPUT");
    expect(out.summary).toContain("회차가 없습니다");
  });

  it("반복이 아닌 일정에는 occurrence를 쓰지 않는다", async () => {
    const single = { ...series, recurrence: { type: "none" } };
    const out = await getTool("update_my_calendar_event").propose(ctx(single), { id: EVENT_ID, occurrence: "2026-12-09", startTime: "10:00" });
    expect(out.summary).toContain("반복 일정이 아니어서");
  });

  it("그 회차만 지우는 카드", async () => {
    const out = await getTool("delete_my_calendar_event").propose(ctx(), { id: EVENT_ID, occurrence: "2026-12-23" });
    expect(out.summary).toContain("회차만 지웁니다");
    expectCardSaid(out, "delete_my_calendar_event");
    expect(out.card.danger).toBe(true);
    expect(out.card.fields.find((f) => f.label === "지울 회차").value).toContain("12월 23일");
  });

  it("빼낸 회차는 펼칠 때 건너뛴다", () => {
    const spans = recurrenceSpans(
      { ...series, recurrence: { ...series.recurrence, exdates: ["2026-12-23"] } },
      new Date("2026-12-15T00:00:00Z"),
      new Date("2027-01-01T00:00:00Z")
    );
    expect(spans.map((s) => s.start.toISOString())).toEqual(["2026-12-16T00:00:00.000Z", "2026-12-30T00:00:00.000Z"]);
  });

  it("수업 일정은 화면에서도 못 고친다고 알려 '캘린더에서 고치라'는 안내를 막는다", async () => {
    const lesson = { ...series, sourceType: "syllabus" };
    const out = await getTool("update_my_calendar_event").propose(ctx(lesson), { id: EVENT_ID, startTime: "10:00" });
    expect(out.error).toBe("NOT_FOUND");
    expect(out.summary).toContain("캘린더 화면도");
  });
});

describe("여러 날 일정의 종료일 바꾸기(#785)", () => {
  const exam = {
    title: "2학기 기말고사 주간",
    start: new Date("2026-12-21T00:00:00Z"),
    end: new Date("2026-12-23T00:00:00Z"),
    isAllDay: true,
    description: "",
    recurrence: { type: "none" },
  };

  it("종일 일정은 endDate만 주면 첫날은 그대로, 마지막 날만 바뀐다", () => {
    const next = planEventUpdate(exam, { endDate: "2026-12-24" });
    expect(next.patch.start.toISOString()).toBe("2026-12-21T00:00:00.000Z");
    expect(next.patch.end.toISOString()).toBe("2026-12-24T00:00:00.000Z");
    expect(next.patch.isAllDay).toBe(true);
    expect(next.after).toBe("2026년 12월 21일 (월) ~ 2026년 12월 24일 (목) 종일");
    expect(planEventUpdate(exam, { endDate: "2026-12-20" }).summary).toBe("마지막 날이 첫날보다 이릅니다.");
  });

  it("시각이 있는 일정은 마지막 날의 같은 끝 시각으로, 반복 일정은 여러 날로 만들지 않는다", () => {
    const camp = { ...exam, isAllDay: false, start: new Date("2026-12-21T00:00:00Z"), end: new Date("2026-12-22T08:00:00Z") };
    expect(planEventUpdate(camp, { endDate: "2026-12-23" }).patch.end.toISOString()).toBe("2026-12-23T08:00:00.000Z");
    const weekly = { ...exam, recurrence: { type: "weekly", days: [1] } };
    expect(planEventUpdate(weekly, { endDate: "2026-12-24" }).summary).toMatch(/반복 일정은 하루 안의 일정만/);
  });
});

describe("예약 제안 이름(r7 db-morning-routine: 이름 없이 불러 「예약 이름을 입력해 주세요」로 한 번 더 돎)", () => {
  test("이름이 비면 할 일 첫 줄로 채운 제안을 낸다", async () => {
    const out = await getTool("manage_schedule").handler({}, {
      action: "propose_create",
      prompt: "그날 할 일과 조언을 정리해 줘\n일정·수업·마감 순서로",
      schedule: { kind: "daily", time: "07:30" },
    });
    expect(out.error).toBeUndefined();
    expect(out.proposal.title).toBe("그날 할 일과 조언을 정리해 줘");
  });
});

describe("앞서 저장한 일정을 다시 넣지 않는다", () => {
  const saved = async () => [{ title: "학부모 상담", start: new Date("2026-12-28T06:00:00Z"), end: new Date("2026-12-28T07:00:00Z"), isAllDay: false }];
  const event = { title: "학부모 상담", date: "2026-12-28", startTime: "15:00", endTime: "16:00" };
  test("이번 말에 없는 제목이고 똑같은 일정이 있으면 카드에 넣지 않는다", async () => {
    const out = await propose(baseCtx(teacher, { listPersonalEvents: saved, userMessage: "그럼 모레 오후 2시에 학년 협의 일정도 넣어 줘" }), event);
    expect(out.error).toBe("ALREADY_SAVED");
  });
  test("앞 대화에서 카드를 눌러 저장한 일정이면 캘린더에서 못 찾아도 한 번 돌려보낸다", async () => {
    const ctx = baseCtx(teacher, { userMessage: "그럼 모레 오후 2시에 학년 협의 일정도 넣어 줘", savedCards: "「학부모 상담」 일정을 저장했습니다.", turnFacts: {} });
    expect((await propose(ctx, { ...event, title: "학년 협의" })).error).toBeUndefined();
    expect((await propose(ctx, event)).error).toBe("ALREADY_SAVED");
    expect((await propose(ctx, event)).error).toBeUndefined();
  });
  test("사용자가 그 제목을 말했으면 전처럼 카드에서 알려 준다", async () => {
    const out = await propose(baseCtx(teacher, { listPersonalEvents: saved, userMessage: "월요일 3시에 학부모 상담 일정 넣어 줘" }), event);
    expect(out.error).toBeUndefined();
    expect(out.summary).toContain("이미 있습니다");
  });
});
