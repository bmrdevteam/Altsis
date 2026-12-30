/**
 * 새 수업 개설(#1159 P1-11): 화면과 같은 controllers/syllabuses.create로, 교과목·교시·강의실·필수 칸은 코드가 먼저 맞춘다.
 */
import { expectCardSaid } from "./helpers/cardSaid.js";
import tool from "../defs/createCourse.tool.js";

const me = { _id: "t1", academyId: "acad", userName: "김교사", auth: "member", schools: [{ school: "s1", schoolAuth: "member" }] };
const slot = (day, period) => ({ type: "checkbox", name: `${day}${period}`, id: `${day}${period}` });
const TIMETABLE = [
  {
    type: "table",
    data: {
      table: [
        [{ type: "text", data: { text: "" } }, { type: "text", data: { text: "월" } }, { type: "text", data: { text: "화" } }],
        [{ type: "text", data: { text: "1교시" } }, slot("월", 1), slot("화", 1)],
        [{ type: "text", data: { text: "2교시" } }, slot("월", 2), slot("화", 2)],
      ],
    },
  },
];
const SYLLABUS_FORM = {
  data: [
    {
      type: "table",
      data: { table: [[{ type: "input", id: "goal", name: "수업 목표", required: true }, { type: "input", id: "memo", name: "비고" }]] },
    },
  ],
};

const SEASON = () => ({
  _id: "season1",
  formTimetable: { data: TIMETABLE },
  formSyllabus: SYLLABUS_FORM,
  subjects: { label: ["교과", "과목"], data: [["과학", "통합과학"], ["국어", "공통국어"]] },
  classrooms: ["과학실", "1-1 교실"],
});

const fakeSyllabuses = (calls) => ({
  create: async (req, res) => {
    calls.push(req.body);
    return res.status(200).send({ syllabus: { _id: "new1", ...req.body } });
  },
});

const ctx = ({ season = SEASON(), mine, courses = [], teachers, calls = [], pageContext } = {}) => ({
  user: me,
  academyId: "acad",
  pageContext,
  deps: {
    loadCreateCourse: async () => ({
      season,
      mine: mine === undefined ? { user: "t1", userId: "teacher1", userName: "김교사", role: "teacher", permissionSyllabusV2: true } : mine,
      teachers: teachers || [
        { user: "t1", userId: "teacher1", userName: "김교사" },
        { user: "t2", userId: "teacher2", userName: "이교사" },
      ],
      courses,
    }),
    syllabusControllers: fakeSyllabuses(calls),
  },
});

const ASK = { classTitle: "환경 과학", subject: "통합과학", periods: ["월 1교시", "화 2교시"], classroom: "과학실", limit: 15, entries: [{ field: "수업 목표", value: "생태계를 이해한다" }] };

describe("create_course(#1159 P1-11)", () => {
  test("화면과 같은 본문으로 개설하고, 학점은 칸 수, 담당 교사는 나, 승인 전이라고 적는다", async () => {
    const calls = [];
    const c = ctx({ calls });
    const card = await tool.propose(c, ASK);
    expectCardSaid(card, "create_course");
    expect(card.error).toBeUndefined();
    expect(card.title).toBe("새 수업 개설");
    expect(card.summary).toContain("과학 / 통합과학");
    expect(card.summary).toContain("월 1교시, 화 2교시(2학점)");
    expect(card.summary).toContain("승인 전");
    // 카드 요약은 사용자에게 보이니 도구 이름을 싣지 않는다.
    expect(card.summary).not.toContain("confirm_course");
    expect(card.input).toEqual({
      classTitle: "환경 과학",
      subject: "과학 / 통합과학",
      periods: ["월1", "화2"],
      classroom: "과학실",
      limit: 15,
      teachers: ["teacher1"],
      entries: [{ field: "goal", value: "생태계를 이해한다" }],
    });
    const done = await tool.commit(c, card.input, { pin: card.pin });
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({
      season: "season1",
      subject: ["과학", "통합과학"],
      classTitle: "환경 과학",
      teachers: [{ _id: "t1", userId: "teacher1", userName: "김교사" }],
      classroom: "과학실",
      point: 2,
      limit: 15,
      info: { goal: "생태계를 이해한다" },
    });
    expect(calls[0].time.map((block) => block.label)).toEqual(["월1", "화2"]);
    expect(done.summary).toContain("개설했습니다(승인 전)");
    expect(done.links[0].path).toBe("/courses/created/new1");
  });

  test("필수 칸이 비면 카드를 만들지 않고 칸 이름을 돌려준다", async () => {
    const out = await tool.propose(ctx(), { ...ASK, entries: [] });
    expect(out.error).toBe("INVALID_INPUT");
    expect(out.summary).toContain("필수 칸");
    expect(out.summary).toContain("수업 목표");
    // 내용을 주지 않았으면 묻지 않고 초안을 지어 다시 부르게 한다(측정 nc-full: 「못 한다」로 끝나던 것).
    expect(out.summary).toContain("묻지 말고");
    expect(out.summary).toContain("entries");
  });

  test("틀린 칸 이름과 빈 필수 칸을 한 번에 알린다(고칠 때마다 다시 부르지 않게)", async () => {
    const out = await tool.propose(ctx(), { ...ASK, entries: [{ field: "없는 칸", value: "x" }] });
    expect(out.summary).toContain("없는 칸: 강의계획서 양식에 없는 칸");
    expect(out.summary).toContain("양식의 칸:");
    expect(out.summary).toContain("필수 칸");
  });

  test("카드는 기본 항목과 넣을 강의계획서 칸을 따로 보여 준다(지은 초안을 누르기 전에 보게)", async () => {
    const card = await tool.propose(ctx(), ASK);
    expect(card.card).toHaveLength(2);
    expect(card.card[1].title).toBe("강의계획서");
    expect(card.card[1].fields).toEqual([{ label: "수업 목표", value: "생태계를 이해한다" }]);
  });

  test("목록에 없는 교과목·강의실·교시는 지어내지 않는다", async () => {
    expect((await tool.propose(ctx(), { ...ASK, subject: "환경" })).summary).toContain("교과목 목록에");
    expect((await tool.propose(ctx(), { ...ASK, classroom: "9-9 교실" })).summary).toContain("강의실 목록에");
    expect((await tool.propose(ctx(), { ...ASK, periods: ["수 5교시"] })).summary).toContain("시간표 양식에 없는 교시");
  });

  test("정원을 말하지 않았으면 묻게 하고, 권한이 없으면 막는다", async () => {
    const { limit, ...noLimit } = ASK;
    expect((await tool.propose(ctx(), noLimit)).summary).toContain("수강정원");
    const out = await tool.propose(ctx({ mine: { user: "t1", userId: "teacher1", userName: "김교사", role: "teacher", permissionSyllabusV2: false } }), ASK);
    expect(out.summary).toContain("권한이 없습니다");
  });

  test("같은 칸에 같은 강의실을 쓰는 수업이 있으면 카드 전에 막는다", async () => {
    const courses = [{ _id: "c1", classTitle: "물리", classroom: "과학실", time: [{ label: "월1" }], teachers: [] }];
    const out = await tool.propose(ctx({ courses }), ASK);
    expect(out.error).toBe("INVALID_INPUT");
    expect(out.summary).toContain("물리");
  });

  test("담당 교사를 말하면 학기 교사 명단에서, 같은 시간에 맡은 수업은 카드에 적는다", async () => {
    const courses = [{ _id: "c2", classTitle: "공통국어 A", classroom: "1-1 교실", time: [{ label: "화2" }], teachers: [{ _id: "t2" }] }];
    const card = await tool.propose(ctx({ courses }), { ...ASK, teachers: ["이교사"] });
    expect(card.input.teachers).toEqual(["teacher2"]);
    expect(card.card[0].note).toContain("「공통국어 A」");
    expect((await tool.propose(ctx(), { ...ASK, teachers: ["박교사"] })).summary).toContain("교사 명단에 없습니다");
  });

  test("수업 개설 화면에서는 따로 개설하지 않고 화면 칸 채우기로 보낸다", async () => {
    const out = await tool.propose(ctx({ pageContext: { pageType: "syllabus-edit" } }), ASK);
    expect(out.summary).toContain("syllabus-draft");
  });

  test("카드 뒤 학기 목록이 바뀌면 저장하지 않는다", async () => {
    const calls = [];
    const card = await tool.propose(ctx({ calls }), ASK);
    const season = SEASON();
    season.classrooms = ["1-1 교실"];
    await expect(tool.commit(ctx({ season, calls }), card.input, { pin: card.pin })).rejects.toThrow(/바뀐 것이 있습니다/);
    expect(calls).toHaveLength(0);
  });

  test("턴 앞 사실: 시키는 말이면 꼭 필요한 값·교과목 목록과 필수 칸만 미리 알리고, 묻기만 하거나 수업 편집 화면이면 읽지 않는다", async () => {
    const note = await tool.preread(ctx(), "환경 과학 수업 새로 개설해 줘");
    expect(note).toContain("「수업 목표」");
    expect(note).not.toContain("비고");
    expect(note).toContain("첫 create_course");
    expect(await tool.preread(ctx(), "내 수업 몇 개야?")).toBe("");
    expect(await tool.preread(ctx({ pageContext: { pageType: "syllabus-edit" } }), "환경 과학 수업 새로 개설해 줘")).toBe("");
    const noRequired = { ...SEASON(), formSyllabus: { data: [] } };
    const bare = await tool.preread(ctx({ season: noRequired }), "새 수업 하나 개설해 줘");
    expect(bare).toContain("교과목(이번 학기 목록: 과학 / 통합과학, 국어 / 공통국어)");
    expect(bare).toContain("수강정원(limit");
    expect(bare).not.toContain("강의계획서 필수 칸");
    expect(note).toContain("[새 수업 개설에 꼭 필요한 값]");
  });

  test("요청 글의 선택지(「2학년 국어로 개설」)는 모델이 빠뜨려도 코드가 고르고 카드에 출처를 적는다(#1703)", async () => {
    const options = [{ value: "all", text: "전체" }, { value: "g1", text: "1학년" }, { value: "g2", text: "2학년" }];
    const season = {
      ...SEASON(),
      formSyllabus: {
        data: [
          {
            type: "table",
            data: { table: [[{ type: "input", id: "goal", name: "수업 목표", required: true }, { type: "select", id: "target", name: "수강대상", options }]] },
          },
        ],
      },
    };
    const math = { _id: "m1", classTitle: "2학년 수학(2반)", time: [{ label: "월1" }], teachers: [], info: { target: "g2" } };
    const calls = [];
    const c = { ...ctx({ season, calls, courses: [math] }), userMessage: "'[피클 시험] 42R 국어' 수업을 2학년 국어로 새로 개설해 줘. 요일·교시는 월요일 1교시로 해 줘." };
    const card = await tool.propose(c, { ...ASK, classTitle: "[피클 시험] 42R 국어", subject: "공통국어", periods: ["월 1교시"], classroom: "" });
    expect(card.error).toBeUndefined();
    expect(card.input.entries).toEqual([
      { field: "goal", value: "생태계를 이해한다" },
      { field: "target", value: "2학년" },
    ]);
    const syllabus = card.card.find((part) => part.title === "강의계획서");
    expect(syllabus.fields).toContainEqual({ label: "수강대상", value: "2학년" });
    expect(card.summary).toContain("요청 글에서 고른 강의계획서 칸: 수강대상 2학년");
    expect(card.summary).toContain("「2학년 수학(2반)」(수강대상 2학년)");
    // 정원을 되물은 뒤 「20명」 턴: 처음 요청까지 합친 taskRequest를 읽는다.
    const answered = await tool.propose({ ...c, userMessage: "20명", taskRequest: c.userMessage + "\n20명" }, { ...ASK, classTitle: "[피클 시험] 42R 국어", subject: "공통국어", periods: ["월 1교시"], classroom: "" });
    expect(answered.input.entries).toContainEqual({ field: "target", value: "2학년" });
    await tool.commit({ ...c, userMessage: "" }, card.input, { pin: card.pin });
    expect(calls[0].info).toEqual({ goal: "생태계를 이해한다", target: "g2" });

    // 선택지가 둘 맞거나(1학년·2학년), 따옴표 이름 안에만 있으면 고르지 않는다.
    const both = await tool.propose({ ...c, userMessage: "1학년 2학년 같이 듣는 국어 개설" }, { ...ASK, subject: "공통국어", periods: ["월 2교시"], classroom: "" });
    expect(both.input.entries).toEqual([{ field: "goal", value: "생태계를 이해한다" }]);
    const quoted = await tool.propose({ ...c, userMessage: "'2학년 모임' 수업 개설" }, { ...ASK, classTitle: "2학년 모임", subject: "공통국어", periods: ["월 2교시"], classroom: "" });
    expect(quoted.input.entries).toEqual([{ field: "goal", value: "생태계를 이해한다" }]);
  });

  test("알아서 정해 달라고 했으면 되묻지 않고 고를 값을 주고, 정원이 비어도 카드를 만든다(2026-12-30 신고)", async () => {
    const courses = [{ classTitle: "내 수업", teachers: [{ _id: "t1" }], time: [{ label: "월1" }] }];
    const note = await tool.preread(ctx({ courses }), "알아서 정해 주세요");
    expect(note).toContain("이번 턴에 create_course를 부릅니다");
    expect(note).toContain("과학 / 통합과학");
    expect(note).toContain("화 1교시");
    expect(note).not.toContain("월 1교시");
    expect(note).not.toContain("한 번에 묻습니다");
    expect(note).toContain("「수업 목표」");
    const { limit, ...unsaid } = ASK;
    expect((await tool.propose(ctx(), unsaid)).error).toBe("INVALID_INPUT");
    const card = await tool.propose({ ...ctx(), decideForMe: true }, unsaid);
    expect(card.input.limit).toBe(20);
  });
});
