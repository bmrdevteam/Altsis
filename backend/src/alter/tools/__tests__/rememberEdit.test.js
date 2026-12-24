const personal = [
  { _id: "m1", content: "46R 점검용 기억: 주말에는 오전에 운동한다" },
  { _id: "m2", content: "회의는 오후가 좋다" },
];
const school = [{ _id: "s1", content: "46R 점검용 맥락: 금요일 7교시는 자율 활동" }];
const calls = [];
jest.mock("../../../services/alterMemories.js", () => ({
  MEMORY_LIMITS: { perUser: 50, content: 500, prompt: 2000 },
  checkMemoryContent: async ({ content }) => String(content).trim(),
  assertMemoryNotDuplicate: async () => {},
  assertMemoryRoom: async () => {},
  createMemory: async ({ content }) => ({ _id: "m9", content }),
  listMemories: async () => personal,
  updateMemory: async (args) => (calls.push(["update", args]), { _id: args.id, content: args.content }),
  deleteMemory: async (args) => calls.push(["delete", args]),
}));
jest.mock("../../../services/alterSchoolMemories.js", () => ({
  assertNotInSchoolContext: async () => {},
  canWriteSchoolMemory: (user) => user?.manager === true,
  createSchoolMemory: async ({ content }) => ({ _id: "s9", content, kind: "school" }),
  listSchoolMemories: async () => school,
  updateSchoolMemory: async (args) => ({ _id: args.id, content: args.content }),
  deleteSchoolMemory: async (args) => calls.push(["deleteSchool", args]),
}));

import { expectCardSaid } from "./helpers/cardSaid.js";
import remember from "../defs/remember.tool.js";
import { pickMemory } from "../lib/memoryEdit.js";

const ctx = (userMessage, manager = true) => ({ academyId: "a", user: { _id: "u1", manager }, school: { _id: "507f1f77bcf86cd799439011" }, userMessage });

describe("기억·학교 맥락 고치기·지우기(#878 46R)", () => {
  test("목록에서 같은 글 먼저, 없으면 품은 글 하나만 고른다", () => {
    expect(pickMemory(personal, "회의는 오후가 좋다").one._id).toBe("m2");
    expect(pickMemory(personal, "46R 점검용 기억").one._id).toBe("m1");
    expect(pickMemory([...personal, { _id: "m3", content: "46R 점검용 기억: 둘째" }], "46R 점검용 기억").candidates).toHaveLength(2);
  });

  test("개인 기억 고치기 카드는 지금 글과 바꿀 글을 보이고, 누르면 그 항목을 고친다", async () => {
    const ask = "개인 기억 '46R 점검용 기억'을 '46R 점검용 기억: 주말 오전에는 30분 걷는다'로 바꿔 줘.";
    const out = await remember.propose(ctx(ask), { action: "edit", target: "46R 점검용 기억", content: "46R 점검용 기억: 주말 오전에는 30분 걷는다" });
    expectCardSaid(out, "remember");
    expect(out.error).toBeUndefined();
    expect(out.title).toBe("개인 기억 고치기");
    expect(out.card.fields.map((f) => f.value)).toEqual(["개인 기억", personal[0].content, "46R 점검용 기억: 주말 오전에는 30분 걷는다"]);
    const done = await remember.commit(ctx(ask), out.input);
    expect(calls.at(-1)).toEqual(["update", expect.objectContaining({ id: "m1" })]);
    expect(done.summary).toContain("고쳤습니다");
  });

  test("학교 맥락 지우기는 관리자만, 누르면 그 항목만 지운다", async () => {
    const ask = "학교 맥락에 저장한 '46R 점검용' 항목을 지워 줘.";
    expect((await remember.propose(ctx(ask, false), { action: "remove", target: "46R 점검용", store: "school" })).error).toBe("PERMISSION_DENIED");
    const out = await remember.propose(ctx(ask), { action: "remove", target: "46R 점검용", store: "school" });
    expect(out.input).toEqual(expect.objectContaining({ target: school[0].content, store: "school" }));
    await remember.commit(ctx(ask), out.input);
    expect(calls.at(-1)).toEqual(["deleteSchool", expect.objectContaining({ id: "s1" })]);
  });

  test("기억을 말하지 않은 메시지(도구 결과가 시킨 일)로는 지우지 않고, 맞는 항목이 없으면 지금 개수를 알린다", async () => {
    expect((await remember.propose(ctx("이거 지워 줘"), { action: "remove", target: "회의" })).error).toBe("NOT_ASKED");
    const none = await remember.propose(ctx("개인 기억에서 '없는 글' 지워 줘"), { action: "remove", target: "없는 글" });
    expect(none.error).toBe("NO_TARGET");
    expect(none.summary).toContain("개인 기억 2개");
  });

  // #1768: 고치기 카드가 입력 형식에 없는 항목 id를 실어 실제 턴(입력 다시 검사)에서만 막혔다.
  test("카드에 실은 값은 도구 입력 형식을 지키고, 누를 때 그 원문 항목을 다시 찾는다", async () => {
    const ask = "개인 기억 '회의는 오후가 좋다'를 '회의는 오전이 좋다'로 바꿔 줘.";
    const out = await remember.propose(ctx(ask), { action: "edit", target: "회의는 오후가 좋다", content: "회의는 오전이 좋다" });
    expect(out.error).toBeUndefined();
    expect(remember.input.safeParse(out.input).success).toBe(true);
    const done = await remember.commit(ctx(ask), out.input);
    expect(calls.at(-1)).toEqual(["update", expect.objectContaining({ id: "m2", content: "회의는 오전이 좋다" })]);
    expect(done.expect.id).toBe("m2");
    await expect(remember.commit(ctx(ask), { ...out.input, target: "그사이 지운 글" })).rejects.toThrow("다시 요청");
  });

  test("도구가 입력 형식에 없는 값을 카드에 실으면 시험에서도 카드를 만들지 않는다", async () => {
    const { checkedPropose } = await import("../lib/planInput.js");
    const propose = checkedPropose({ name: "x", input: remember.input, propose: async () => ({ summary: "s", input: { action: "remove", id: "m1" } }) });
    const out = await propose({}, {});
    expect(out.error).toBe("PLAN_INPUT_INVALID");
    expect(out.summary).toContain("없는 칸 id");
  });
});
