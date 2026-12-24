import manageCourse from "../defs/manageCourse.tool.js";
import { matchSlots, slotText, timetableSlots } from "../lib/timetableSlots.js";

// 시간표 양식: 첫 줄은 요일 머리, 줄마다 첫 칸이 시각(교시명), 나머지는 고를 수 있는 체크 칸(이름 = 저장 키).
const cell = (text) => ({ type: "paragraph", data: { text } });
const time = (label, start, end) => ({ type: "timeRange", timeRangeStart: start, timeRangeEnd: end, timeRangeDisplayText: label });
const box = (name) => ({ type: "checkbox", id: `id-${name}`, name });
const form = [
  {
    type: "table",
    data: {
      table: [
        [cell("교시"), cell("월"), cell("화"), cell("수")],
        [time("1교시", "09:00", "09:45"), box("월1"), box("화1"), box("수1")],
        [time("2교시", "09:55", "10:40"), box("월2"), box("화2"), box("수2")],
        [time("3교시", "10:50", "11:35"), box("월3"), box("화3"), box("수3")],
      ],
    },
  },
];

describe("시간표 양식 칸 읽기(lib/timetableSlots.js)", () => {
  test("체크 칸마다 화면과 같은 블록(label·day·start·end)과 요일·교시를 읽는다", () => {
    const slots = timetableSlots(form);
    expect(slots).toHaveLength(9);
    expect(slots[0]).toEqual({ label: "월1", day: "월", start: "09:00", end: "09:45", weekday: "월", period: 1 });
  });

  test("말한 교시를 요일+숫자나 칸 이름으로 맞추고, 없는 교시는 고를 수 있는 칸을 보여 준다", () => {
    const slots = timetableSlots(form);
    expect(matchSlots(slots, ["수요일 3교시", "월 2교시", "화1"]).blocks.map((b) => b.label)).toEqual(["월2", "화1", "수3"]);
    const wrong = matchSlots(slots, ["금 1교시"]).error;
    expect(wrong).toMatch(/시간표 양식에 없는 교시입니다: 금 1교시\. 양식의 요일: [^.]*\. 고를 수 있는 칸 예: 월 1교시/);
    expect(wrong).toContain("사용자에게 물으세요");
    expect(matchSlots([], ["월 1교시"]).error).toMatch(/교시 칸이 없습니다/);
    expect(slotText([{ label: "수3" }, { label: "월2" }])).toBe("월 2교시, 수 3교시");
  });
});

const T1 = "t1";
const course = {
  _id: "c1".padEnd(24, "0"),
  classTitle: "과학 탐구",
  user: "t9",
  teachers: [{ _id: T1, confirmed: false }],
  count: 0,
  limit: 20,
  season: "season1",
  classroom: "과학실",
  time: [{ label: "월1", day: "월", start: "09:00", end: "09:45" }],
  point: 2,
  subject: ["과학"],
  info: {},
};
const other = { _id: "c2", classTitle: "물리 실험", classroom: "과학실", time: [{ label: "수3" }] };
const ctx = (syllabus = course, extra = {}) => ({
  academyId: "eval",
  user: { _id: T1, academyId: "eval" },
  school: { _id: "school1" },
  seasonId: "season1",
  deps: {
    loadCourseTarget: async () => ({ manager: false, canEditSyllabus: true, canInvite: true, courses: [syllabus] }),
    loadSyllabus: async () => syllabus,
    loadTimeContext: async () => ({ formData: form, courses: [syllabus, other] }),
    ...extra,
  },
});

describe("manage_course time: 수업 시간 바꾸기", () => {
  test("카드는 전·후 교시를 보이고, 저장은 수업 수정 화면과 같은 updateV2에 시간표 칸 블록을 넘긴다", async () => {
    const plan = await manageCourse.propose(ctx(), { course: "과학", action: "time", periods: ["화 2교시", "월 3교시"] });
    expect(plan.summary).toBe("「과학 탐구」의 수업 시간을 월 1교시 → 월 3교시, 화 2교시로 바꿉니다(수강생 0명). 강의실·정원 등 다른 수업 정보는 그대로입니다.");
    expect(plan.input).toEqual({ course: course._id, action: "time", periods: ["월3", "화2"] });
    expect(plan.card.fields).toEqual([{ label: "수업", value: "과학 탐구" }, { label: "수업 시간", value: "월 3교시, 화 2교시", before: "월 1교시" }]);

    const calls = [];
    const syllabusControllers = { updateV2: async (req, res) => (calls.push(req.body), res.status(200).send({ syllabus: {} })) };
    const done = await manageCourse.commit(ctx(course, { syllabusControllers }), plan.input, { pin: plan.pin });
    expect(calls[0].time).toEqual([
      { label: "월3", day: "월", start: "10:50", end: "11:35" },
      { label: "화2", day: "화", start: "09:55", end: "10:40" },
    ]);
    expect(calls[0]).toMatchObject({ classroom: "과학실", limit: 20, classTitle: "과학 탐구" });
    expect(done.summary).toMatch(/수업 시간을 바꿨습니다/);
  });

  test("수강생이 있거나 같은 강의실을 같은 칸에 쓰는 수업이 있으면 카드 대신 까닭", async () => {
    const enrolled = await manageCourse.propose(ctx({ ...course, count: 3 }), { course: "과학", action: "time", periods: ["화 2교시"] });
    expect(enrolled.summary).toMatch(/수강생이 3명 있어 수업 시간을 바꿀 수 없습니다/);
    const clash = await manageCourse.propose(ctx(), { course: "과학", action: "time", periods: ["수 3교시"] });
    expect(clash.summary).toMatch(/강의실 「과학실」을 쓰는 수업이 있어 저장할 수 없습니다: 물리 실험/);
    const same = await manageCourse.propose(ctx(), { course: "과학", action: "time", periods: ["월 1교시"] });
    expect(same.summary).toMatch(/이미 월 1교시입니다/);
  });

  test("카드 뒤 시간·수강생이 바뀌었으면 저장하지 않는다", async () => {
    const plan = await manageCourse.propose(ctx(), { course: "과학", action: "time", periods: ["화 2교시"] });
    const moved = { ...course, count: 1 };
    await expect(manageCourse.commit(ctx(moved, { syllabusControllers: { updateV2: async () => {} } }), plan.input, { pin: plan.pin })).rejects.toMatchObject({
      code: "CHANGED_SINCE_CARD",
    });
  });

  test("같은 칸에 고르는 칸 값(수강대상)이 같은 수업이 있으면 막지 않고 알린다(#1703)", async () => {
    const pick = { type: "select", id: "target", name: "수강대상", options: [{ value: "all", text: "전체" }, { value: "g2", text: "2학년" }, { value: "g3", text: "3학년" }] };
    const fields = [{ id: "target", name: "수강대상", options: pick.options }];
    const mine = { ...course, info: { target: "g2" } };
    const math = { _id: "c3", classTitle: "2학년 수학(2반)", classroom: "", time: [{ label: "월2" }], info: { target: "g2" } };
    const third = { _id: "c4", classTitle: "3학년 영어", classroom: "", time: [{ label: "월2" }], info: { target: "g3" } };
    const open = { _id: "c5", classTitle: "전체 체육", classroom: "", time: [{ label: "월2" }], info: {} };
    const c = ctx(mine, { loadTimeContext: async () => ({ formData: form, courses: [mine, math, third, open], fields }) });
    const plan = await manageCourse.propose(c, { course: "과학", action: "time", periods: ["월 2교시"] });
    expect(plan.card.note).toContain("「2학년 수학(2반)」(수강대상 2학년)");
    expect(plan.card.note).not.toContain("3학년 영어");
    expect(plan.card.note).not.toContain("전체 체육");
    expect(plan.summary).toContain("학생 시간이 겹칠 수 있습니다");
    // 기본값(첫 선택지)인 수업은 비교하지 않는다.
    const plain = ctx(course, { loadTimeContext: async () => ({ formData: form, courses: [course, math], fields }) });
    expect((await manageCourse.propose(plain, { course: "과학", action: "time", periods: ["월 2교시"] })).card.note).not.toContain("겹칠 수");
  });

  test("지금 교시 하나를 바꾸라는 말이면 말하지 않은 지금 교시는 그대로 둔다(#1159 41R)", async () => {
    const two = { ...course, time: [{ label: "월2", day: "월" }, { label: "수3", day: "수" }] };
    const free = async () => ({ formData: form, courses: [two] });
    const said = ctx(two, { loadTimeContext: free });
    said.userMessage = "과학 탐구 수업 시간을 수요일 3교시에서 수요일 1교시로 바꿔 줘.";
    const plan = await manageCourse.propose(said, { course: "과학", action: "time", periods: ["수 1교시"] });
    expect(plan.input.periods).toEqual(["월2", "수1"]);
    expect(plan.summary).toContain("말에 없던 월 2교시는 그대로 둡니다.");
    // 지금 교시를 말하지 않으면 넘긴 교시가 전체다.
    const whole = ctx(two, { loadTimeContext: free });
    whole.userMessage = "과학 탐구는 화요일 1교시 한 번으로 바꿔 줘";
    expect((await manageCourse.propose(whole, { course: "과학", action: "time", periods: ["화 1교시"] })).input.periods).toEqual(["화1"]);
  });
});
