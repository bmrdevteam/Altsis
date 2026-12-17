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
  deps: { readableFormPairs: async () => ({ visible: pairs.map((f) => ({ form: f, board })) }) },
});

describe("read_activity(#1521)", () => {
  test("두 활동의 문항·설정을 고치지 않고 읽는다", async () => {
    const pairs = [form("a", "2029 선택옵션 원본"), form("c", "2029 선택옵션 복사본", { isDraft: true, settings: {} })];
    const out = await readActivity.handler(ctx(pairs), { activities: ["2029 선택옵션 원본", "2029 선택옵션 복사본"] });
    expect(out.activities.map((one) => one.title)).toEqual(["2029 선택옵션 원본", "2029 선택옵션 복사본"]);
    expect(out.activities[0].questions[1]).toMatch(/보기: 가 \/ 나/);
    expect(out.activities[1].settings).toEqual(["비공개(작성자만 봄)", "마감 없음"]);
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
