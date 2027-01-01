import readActivity from "../defs/readActivity.tool.js";

const form = (id, title, extra = {}) => ({
  _id: id.repeat(24),
  title,
  isDraft: false,
  settings: { closeAt: new Date("2029-01-10T14:59:00Z") },
  fields: [
    { type: "text", label: "이름", required: true },
    { type: "select", label: "선택", options: ["가", "나"] },
  ],
  ...extra,
});
const board = { _id: "b".repeat(24), name: "Altsis 개발팀" };
const ctx = (pairs) => ({
  user: { _id: "u1", auth: "owner" },
  academyId: "acad",
  school: { _id: "s1" },
  pageContext: {},
  deps: { boardActivityPairs: async () => ({ visible: pairs.map((f) => ({ form: f, board })) }) },
});

describe("read_activity(#1521)", () => {
  test("두 활동의 문항·설정을 고치지 않고 읽는다", async () => {
    const pairs = [form("a", "2029 선택옵션 원본"), form("c", "2029 선택옵션 복사본", { isDraft: true, settings: {} })];
    const out = await readActivity.handler(ctx(pairs), { activities: ["2029 선택옵션 원본", "2029 선택옵션 복사본"] });
    expect(out.activities.map((one) => one.title)).toEqual(["2029 선택옵션 원본", "2029 선택옵션 복사본"]);
    expect(out.activities[0].questions[1]).toMatch(/보기: 가 \/ 나/);
    expect(out.activities[1].settings).toEqual(["비공개(작성자만 봄)", "마감 없음", "제출 뒤 응답 수정·삭제 비허용", "여러 번 응답 비허용"]); // 끈 설정도 적는다(#1964)
    expect(readActivity.readOnly).toBe(true);
  });

  test("못 찾은 이름은 까닭을 준다", async () => {
    const out = await readActivity.handler(ctx([form("a", "원본")]), { activities: ["없는 활동"] });
    expect(out.activities).toEqual([]);
    expect(out.error).toMatch(/없는 활동/);
  });

  test("따옴표로 부른 이름과 똑같은 활동은 턴 앞에 미리 읽는다(41R)", async () => {
    const pairs = [form("a", "[Muse 시험] 2029 선택옵션 원본"), form("c", "[Muse 시험] 2029 선택옵션 복사본", { isDraft: true, settings: {} })];
    const note = await readActivity.preread(ctx(pairs), "기존 양식 '[Muse 시험] 2029 선택옵션 원본' 과 '[Muse 시험] 2029 선택옵션 복사본' 중 어느 쪽이 나은지 조언만 해줘");
    expect(note).toContain("「[Muse 시험] 2029 선택옵션 원본」(");
    expect(note).toContain("「[Muse 시험] 2029 선택옵션 복사본」(");
    expect(note).toContain("비공개(작성자만 봄)");
    expect(await readActivity.preread(ctx(pairs), "'없는 이름' 알려 줘")).toBe("");
    expect(await readActivity.preread(ctx(pairs), "따옴표 없는 말")).toBe("");
  });
});

describe("read_activity 같은 이름 활동 미리 읽기(#1521 47R)", () => {
  test("원본과 「(복사)」를 함께 부르고 같은 이름이 둘이어도 건너뛰지 않고 모두 읽어 id로 가른다", async () => {
    const pairs = [form("a", "[피클 시험] 47R 설문"), form("c", "[피클 시험] 47R 설문 (복사)"), form("d", "[피클 시험] 47R 설문 (복사)", { isDraft: true })];
    const note = await readActivity.preread(ctx(pairs), "'[피클 시험] 47R 설문'과 '[피클 시험] 47R 설문 (복사)' 중 응답 받기에 더 좋은 쪽이 어느 쪽인지 조언만 해 줘. 아직 수정하지 마.");
    expect(note).toContain("「[피클 시험] 47R 설문」(Altsis 개발팀) 설정");
    expect(note).toContain(`(같은 이름 2개 중 하나, id ${"c".repeat(24)})`);
    expect(note).toContain(`(같은 이름 2개 중 하나, id ${"d".repeat(24)})`);
    expect(note).toContain("보드·id로 가르고");
  });
});

describe("read_activity 연 보드 목록(#1724)", () => {
  test("이름으로 못 찾고 보드를 연 화면이면 그 보드 활동(비공개 포함)과 문항 수를 준다", async () => {
    const pairs = [form("a", "45R 활동A", { isDraft: true }), form("c", "45R 활동A (복사)", { isDraft: true })];
    const out = await readActivity.handler({ ...ctx(pairs), pageContext: { boardId: board._id } }, { activities: ["비공개 활동"] });
    expect(out.error).toBeUndefined();
    expect(out.boardActivities).toEqual([
      { id: "a".repeat(24), title: "45R 활동A", private: true, questions: 2 },
      { id: "c".repeat(24), title: "45R 활동A (복사)", private: true, questions: 2 },
    ]);
    expect(out.summary).toContain("「45R 활동A」 비공개, 문항 2개");
  });

  const openBoard = (pairs) => ({ ...ctx(pairs), pageContext: { boardId: board._id } });
  const many = Array.from({ length: 53 }, (_, i) => ({ ...form("a", `활동 ${i + 1}`, { isDraft: i < 3 }), _id: String(i).padStart(24, "0") }));

  test("이름 없이 「이 보드에 활동 몇 개」를 물으면 전체 수를 주고, 목록은 줄였다고 밝힌다", async () => {
    expect(readActivity.input.safeParse({}).success).toBe(true);
    const out = await readActivity.handler(openBoard(many), {});
    expect(out.error).toBeUndefined();
    expect(out.total).toBe(53);
    expect(out.summary).toContain("활동 53개(공개 50개, 비공개 3개");
    expect(out.summary).toContain("앞 40개만");
    expect(out.boardActivities).toHaveLength(40);
  });

  test("다른 보드의 활동은 세지 않고, 보드도 이름도 없으면 무엇이 모자란지 말한다", async () => {
    const elsewhere = { ...ctx(many), pageContext: { boardId: "e".repeat(24) } };
    expect((await readActivity.handler(elsewhere, {})).error).toContain("0개");
    expect((await readActivity.handler(ctx(many), {})).error).toContain("이름이 필요합니다");
  });

  test("활동 탭 규칙: 남의 비공개 초안·웹앱은 빼고, 내 초안과 구성원 활동은 읽는다", async () => {
    const me = { _id: "u1" };
    const board = { _id: "b1", school: "s1" };
    const forms = [
      { _id: "f1", board: "b1", isActive: true, isDraft: true, creator: "u1", title: "내 초안" },
      { _id: "f2", board: "b1", isActive: true, isDraft: true, creator: "u2", title: "남 초안" },
      { _id: "f3", board: "b1", isActive: true, kind: "app", creator: "u1", title: "웹앱" },
    ];
    const lean = (rows) => ({ limit: () => ({ lean: async () => rows }) });
    const models = { Board: () => ({ find: () => lean([board]) }), AltForm: () => ({ find: () => lean(forms) }) };
    jest.resetModules();
    jest.doMock("../../../models/index.js", () => models);
    const { boardActivityPairs } = await import("../lib/activityPairs.js");
    const { visible } = await boardActivityPairs({
      academyId: "a",
      user: me,
      schoolId: "s1",
      judge: async () => ({ allowed: true, role: "teacher" }),
    });
    expect(visible.map((pair) => pair.form.title)).toEqual(["내 초안"]);
    const given = await boardActivityPairs({ academyId: "a", user: me, boards: [board], judge: async () => ({ allowed: true, role: "teacher" }) });
    expect(given.visible).toHaveLength(1);
    jest.dontMock("../../../models/index.js");
  });
});
