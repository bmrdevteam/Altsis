/**
 * 문서 점검 실행기(executeDocumentReviewSkill) 특성 시험(#873).
 */
jest.mock("../../src/services/aiProvider.js", () =>
  require("../helpers/fakeProvider.js").mockAiProviderModule()
);
jest.mock("../../src/services/aiUsage.js", () => ({ logAIUsage: jest.fn() }));

import { executeDocumentReviewSkill } from "../../src/services/aiSkills.js";
import { logAIUsage } from "../../src/services/aiUsage.js";
import { fakeProvider } from "../helpers/fakeProvider.js";
import { academy } from "../fixtures/approvalForm.js";

const DOC = "수상경력: 교내 과학탐구대회 동상\n행동특성: 성실함.";

const run = (context = {}, message = "") =>
  executeDocumentReviewSkill({
    academyId: "test",
    user: { _id: "u1", userId: "teacher01" },
    academy: academy(),
    season: null,
    school: null,
    context: { documentTitle: "[시험] 학생부", documentText: DOC, ...context },
    message,
  });

const usage = (n) => ({ promptTokens: n, candidatesTokens: n, thoughtsTokens: 0, totalTokens: 2 * n });
const goodJson = () =>
  JSON.stringify({
    summary: "대체로 지침에 맞습니다.",
    overallLevel: "fair",
    items: [
      { field: "행동특성 · 성실함", level: "needs_work", comment: "근거가 없습니다.", quote: "성실함.", suggestion: "", exampleBefore: "성실함.", exampleAfter: "과제를 기한 안에 냄." },
      { field: "수상경력 · 과학탐구대회", level: "good", comment: "적절합니다." },
    ],
  });

beforeEach(() => {
  fakeProvider.reset();
  logAIUsage.mockClear();
});

describe("① 정상", () => {
  test("JSON 리포트를 항목별 점검과 대화용 글로 돌려준다", async () => {
    fakeProvider.reply(goodJson());
    const out = await run();
    expect(out).toMatchObject({ skill: "document-review", draft: null });
    expect(out.review.overallLevel).toBe("fair");
    expect(out.review.items.map((i) => [i.field, i.level])).toEqual([
      ["행동특성 · 성실함", "needs_work"],
      ["수상경력 · 과학탐구대회", "good"],
    ]);
    expect(out.review.items[0]).toMatchObject({ quote: "성실함.", exampleAfter: "과제를 기한 안에 냄." });
    expect(out.text).toContain("대체로 지침에 맞습니다.");
    expect(out.text).toContain("- 행동특성 · 성실함");
    expect(out.text).toContain("변경 후: 과제를 기한 안에 냄.");
    expect(fakeProvider.calls).toHaveLength(1);
  });
});

describe("② 프롬프트 계약", () => {
  test("문서 본문·제목·섹션 이름·교사가 준 문장이 프롬프트에 들어간다", async () => {
    fakeProvider.reply(goodJson());
    await run({ fieldNames: ["수상경력", "행동특성"] }, "'수업 시간에 늘 발표를 도맡아 함' 문장도 봐 줘");
    const prompt = fakeProvider.userText(0);
    expect(prompt).toContain(`## 점검 대상 문서\n${DOC}`);
    expect(prompt).toContain("- 제목: [시험] 학생부");
    expect(prompt).toContain('"수상경력", "행동특성"');
    expect(prompt).toContain("## 교사가 준 점검할 문장");
    expect(prompt).toContain("- 수업 시간에 늘 발표를 도맡아 함");
    expect(prompt).toContain('"overallLevel": "good|fair|needs_work"');
  });
});

describe("③ 잘못된 입력·응답·오류", () => {
  test("점검할 내용이 없으면 모델을 부르지 않고 400", async () => {
    await expect(run({ documentText: "" })).rejects.toMatchObject({ status: 400 });
    expect(fakeProvider.calls).toHaveLength(0);
  });

  test("JSON이 아니면 한 번 다시 묻고, 다시 받은 리포트를 쓴다", async () => {
    fakeProvider.reply("{ 잘린 응답", usage(2)).reply(goodJson(), usage(3));
    const out = await run();
    expect(fakeProvider.calls).toHaveLength(2);
    const retry = fakeProvider.calls[1].messages;
    expect(retry.map((m) => m.role)).toEqual(["user", "assistant", "user"]);
    expect(retry[1].content).toBe("{ 잘린 응답");
    expect(out.review.items).toHaveLength(2);
  });

  test("다시 물어도 비면 오류를 던지고 실패 사용량을 남긴다", async () => {
    fakeProvider.reply("{ 잘린 응답").reply("");
    await expect(run()).rejects.toMatchObject({ code: "AI_EMPTY_RESPONSE" });
    expect(logAIUsage).toHaveBeenCalledWith("test", expect.objectContaining({ success: false, errorCode: "AI_EMPTY_RESPONSE" }));
  });

  test("제공자 오류는 오류 코드를 붙여 그대로 던진다", async () => {
    fakeProvider.fail(Object.assign(new Error("boom"), { status: 401 }));
    await expect(run()).rejects.toMatchObject({ status: 401, code: "AI_INVALID_API_KEY" });
  });
});

describe("④ 사용량 합산", () => {
  test("다시 물은 호출까지 사용량을 더해 성공 기록에 남긴다", async () => {
    fakeProvider.reply("{ 잘린 응답", usage(2)).reply(goodJson(), usage(3));
    const out = await run();
    expect(out.tokenUsage).toEqual(usage(5));
    expect(logAIUsage).toHaveBeenCalledWith("test", expect.objectContaining({ success: true, tokenUsage: usage(5) }));
  });
});
