/**
 * 강의계획서 초안 실행기(executeSyllabusDraftSkill) 특성 시험(#873).
 * 칸 묶음 나누기(8칸씩), 빈 칸 보완 호출, 뒤 묶음 실패 건너뛰기를 고정한다.
 */
jest.mock("../../src/services/aiProvider.js", () =>
  require("../helpers/fakeProvider.js").mockAiProviderModule()
);
jest.mock("../../src/services/aiUsage.js", () => ({ logAIUsage: jest.fn() }));

import { executeSyllabusDraftSkill } from "../../src/services/aiSkills.js";
import { logAIUsage } from "../../src/services/aiUsage.js";
import { fakeProvider } from "../helpers/fakeProvider.js";
import { academy } from "../fixtures/approvalForm.js";

const input = (name) => ({ type: "input", id: `id-${name}`, name });
const formSyllabus = (names) => ({ data: [{ type: "table", data: { table: names.map((n) => [input(n)]) } }] });
const BASIC = ["개설배경", "수업목표", "평가방법"];
const MANY = Array.from({ length: 10 }, (_, i) => `${i + 1}주차 학습내용`);

const run = (names = BASIC, message = "기후 위기 토론 수업 초안 써 줘", extra = {}) =>
  executeSyllabusDraftSkill({
    academyId: "test",
    user: { _id: "u1", userId: "teacher01" },
    academy: academy(),
    season: null,
    school: null,
    context: { formSyllabus: formSyllabus(names), ...extra },
    message,
  });

const usage = (n) => ({ promptTokens: n, candidatesTokens: n, thoughtsTokens: 0, totalTokens: 2 * n });
const answer = (names, value = (n) => `${n} 내용`) =>
  JSON.stringify({ summary: "요약", items: names.map((field) => ({ field, value: value(field) })) });
const valueOf = (out, field) => out.draft.items.find((i) => i.field === field)?.value;

beforeEach(() => {
  fakeProvider.reset();
  logAIUsage.mockClear();
});

describe("① 정상", () => {
  test("칸마다 값을 채운 강의계획서 초안을 돌려준다", async () => {
    fakeProvider.reply(answer(BASIC));
    const out = await run();
    expect(out.skill).toBe("syllabus-draft");
    expect(out.draft.kind).toBe("syllabus");
    expect(out.draft.items.map((i) => [i.field, i.value])).toEqual(BASIC.map((n) => [n, `${n} 내용`]));
    expect(out.draft.leftOut).toBeDefined();
    expect(out.text).toContain("3/");
    expect(fakeProvider.calls).toHaveLength(1);
  });

  test("칸이 8개를 넘으면 8칸씩 나눠 부르고 결과를 합친다", async () => {
    fakeProvider.reply(answer(MANY.slice(0, 8))).reply(answer(MANY.slice(8)));
    const out = await run(MANY);
    expect(fakeProvider.calls).toHaveLength(2);
    expect(fakeProvider.userText(0)).toContain("8주차 학습내용");
    expect(fakeProvider.userText(0)).not.toContain('- "9주차 학습내용"');
    expect(fakeProvider.userText(1)).toContain("10주차 학습내용");
    expect(out.draft.items.filter((i) => i.value)).toHaveLength(10);
  });

  test("빈 칸이 남으면 그 칸만 한 번 더 채운다", async () => {
    fakeProvider.reply(answer(BASIC, (n) => (n === "평가방법" ? "" : `${n} 내용`))).reply(answer(["평가방법"], () => "보완한 평가"));
    const out = await run();
    expect(fakeProvider.calls).toHaveLength(2);
    expect(fakeProvider.userText(1)).toContain("평가방법");
    expect(valueOf(out, "평가방법")).toBe("보완한 평가");
  });
});

describe("묶음 사이와 비워 둔 칸(#3223 112묶음)", () => {
  test("뒤 묶음은 앞 묶음이 쓴 글을 보고, 앞 묶음은 뒤에 쓸 칸을 안다", async () => {
    fakeProvider.reply(answer(MANY.slice(0, 8), (n) => `${n} 관찰 목록 만들기`)).reply(answer(MANY.slice(8)).replace("요약", "열 주 모두 썼습니다"));
    expect((await run(MANY)).draft.summary).toBe("열 주 모두 썼습니다");
    expect(fakeProvider.userText(0)).toContain("이어서 따로 쓸 항목");
    expect(fakeProvider.userText(0)).toContain('"10주차 학습내용"');
    expect(fakeProvider.userText(1)).toContain("먼저 쓴 항목");
    expect(fakeProvider.userText(1)).toContain("3주차 학습내용 관찰 목록 만들기");
    // 요약은 모두 본 마지막 묶음이 쓴다. 첫 묶음이 쓰면 「1~6주차까지 썼다」고 말한다.
    expect(fakeProvider.userText(0)).toContain('"summary": ""');
    expect(fakeProvider.userText(1)).toContain('"summary": "선생님에게');
  });

  test("선생님이 정할 비율 칸은 다시 채우지 않고 무엇을 비웠는지 알린다", async () => {
    const names = ["평가방법", "평가계획.본인.비율"];
    fakeProvider.reply(JSON.stringify({ summary: "요약", items: [{ field: "평가방법", value: "관찰 기록" }], undecided: ["평가계획.본인.비율", "없는 칸"] }));
    const out = await run(names);
    expect(fakeProvider.calls).toHaveLength(1);
    expect(valueOf(out, "평가계획.본인.비율")).toBe("");
    expect(out.draft.summary).toContain("말씀이 없어 비워 둔 칸: 평가계획.본인.비율.");
    expect(out.text).toContain("1/2칸");
  });
});

describe("② 프롬프트 계약", () => {
  test("요청·칸 이름·JSON 출력 지시가 들어간다", async () => {
    fakeProvider.reply(answer(BASIC));
    await run();
    const prompt = fakeProvider.userText(0);
    expect(prompt).toContain("기후 위기 토론 수업 초안 써 줘");
    for (const n of BASIC) expect(prompt).toContain(n);
    expect(fakeProvider.calls[0].systemInstruction).toContain("Output a single valid JSON object only.");
  });
});

describe("③ 잘못된 입력·응답·오류", () => {
  test("입력 칸이 없거나 쓸 정보가 없으면 모델을 부르지 않고 400", async () => {
    await expect(run([])).rejects.toMatchObject({ status: 400, message: "작성할 강의계획서 입력 항목이 없습니다." });
    await expect(run(BASIC, "")).rejects.toMatchObject({ status: 400 });
    expect(fakeProvider.calls).toHaveLength(0);
  });

  test("JSON이 아니면 같은 묶음을 한 번 다시 묻는다", async () => {
    fakeProvider.reply("초안입니다").reply(answer(BASIC));
    const out = await run();
    expect(fakeProvider.calls[1].messages.map((m) => m.role)).toEqual(["user", "assistant", "user"]);
    expect(valueOf(out, "수업목표")).toBe("수업목표 내용");
  });

  test("첫 묶음 실패는 던지고, 뒤 묶음 실패는 그 칸을 비운 채 넘어간다", async () => {
    fakeProvider.fail(Object.assign(new Error("boom"), { status: 401 }));
    await expect(run()).rejects.toMatchObject({ status: 401 });

    fakeProvider.reset();
    fakeProvider
      .reply(answer(MANY.slice(0, 8)))
      .fail(new Error("뒤 묶음 실패"))
      .reply(answer(MANY.slice(8)));
    const out = await run(MANY);
    expect(out.draft.items.filter((i) => i.value)).toHaveLength(10);
    expect(fakeProvider.calls).toHaveLength(3);
  });

  test("모든 칸이 비면 400", async () => {
    fakeProvider.reply(answer(BASIC, () => ""));
    await expect(run()).rejects.toMatchObject({ status: 400, message: expect.stringContaining("초안을 만들지 못했습니다") });
  });
});

describe("④ 사용량 합산", () => {
  test("묶음·다시 묻기·보완 호출의 사용량을 모두 더한다", async () => {
    fakeProvider
      .reply("초안입니다", usage(1))
      .reply(answer(MANY.slice(0, 8)), usage(2))
      .reply(answer(MANY.slice(8, 9)), usage(3))
      .reply(answer(MANY.slice(9)), usage(4));
    const out = await run(MANY);
    expect(out.tokenUsage).toEqual(usage(10));
    expect(logAIUsage).toHaveBeenCalledWith("test", expect.objectContaining({ success: true, tokenUsage: usage(10) }));
  });
});

describe("무엇에 관한 수업인지 모르면 먼저 묻는다", () => {
  const ASK = "<<<ASK>>>\n- 무엇에 관한 수업인지\n<<<END_ASK>>>";
  test("수업명·자료가 없을 때만 묻고, 다시 부르지 않는다", async () => {
    fakeProvider.reply(ASK);
    const out = await run(BASIC, "강의계획서 초안 써 줘");
    expect(out).toMatchObject({ skill: "syllabus-draft", draft: null });
    expect(out.text).toContain("무엇에 관한 수업인지");
    expect(fakeProvider.calls).toHaveLength(1);
    fakeProvider.reset();
    fakeProvider.reply(answer(BASIC));
    await run(BASIC, "강의계획서 초안 써 줘", { classTitle: "지역 탐구" });
    expect(fakeProvider.userText(0)).not.toContain("<<<ASK>>>");
  });
});
