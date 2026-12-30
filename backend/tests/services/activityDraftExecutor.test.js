/**
 * 활동 양식 초안 실행기(executeActivityDraftSkill) 특성 시험(#873).
 * 설문 문항이 겹치면 한 번 고쳐 쓰게 하고, 나아졌을 때만 받는 동작까지 고정한다.
 */
jest.mock("../../src/services/aiProvider.js", () =>
  require("../helpers/fakeProvider.js").mockAiProviderModule()
);
jest.mock("../../src/services/aiUsage.js", () => ({ logAIUsage: jest.fn() }));

import { executeActivityDraftSkill } from "../../src/services/aiSkills.js";
import { logAIUsage } from "../../src/services/aiUsage.js";
import { fakeProvider } from "../helpers/fakeProvider.js";
import { academy } from "../fixtures/approvalForm.js";

const run = (context = {}, message = "현장체험학습 참가 신청 활동 만들어 줘") =>
  executeActivityDraftSkill({
    academyId: "test",
    user: { _id: "u1", userId: "teacher01" },
    academy: academy(),
    season: null,
    school: null,
    context,
    message,
  });

const usage = (n) => ({ promptTokens: n, candidatesTokens: n, thoughtsTokens: 0, totalTokens: 2 * n });
const wrap = (obj) => `<<<JSON>>>\n${JSON.stringify(obj)}\n<<<END>>>`;
const SCALE = ["매우 그렇다", "그렇다", "보통", "아니다"];
const survey = (labels) =>
  wrap({
    title: "수업 만족도 설문",
    description: "수업을 돌아봅니다.",
    fields: labels.map((label) => ({ label, type: "radio", required: true, options: SCALE })),
    settings: {},
    rubrics: [],
  });
const DUP = ["수업 전반에 만족한다", "수업 전반에 만족한다", "과제 양이 알맞다"];
const FIXED = ["수업 전반에 만족한다", "설명이 이해하기 쉬웠다", "과제 양이 알맞다"];

beforeEach(() => {
  fakeProvider.reset();
  logAIUsage.mockClear();
});

describe("① 정상", () => {
  test("활동 제목·필드·설정을 정규화해 돌려준다", async () => {
    fakeProvider.reply(
      wrap({
        title: "체험학습 신청",
        description: "참가 여부를 받습니다.",
        fields: [
          { label: "참가 여부", type: "radio", required: true, options: ["참가", "불참"] },
          { label: "하고 싶은 말", type: "textarea" },
        ],
        settings: { allowResubmit: true },
      })
    );
    const out = await run({ formType: "application" });
    expect(out.skill).toBe("activity-draft");
    expect(out.draft).toMatchObject({ kind: "activity", writeMode: "create", title: "체험학습 신청", description: "참가 여부를 받습니다." });
    expect(out.draft.fields.map((f) => [f.label, f.type])).toEqual([
      ["참가 여부", "radio"],
      ["하고 싶은 말", "textarea"],
    ]);
    expect(out.draft.fields[0].options).toEqual(["참가", "불참"]);
    expect(out.draft.settings.allowResubmit).toBe(true);
    expect(out.text).toMatch(/^「체험학습 신청」 .+ 초안을 만들었습니다\./);
    expect(fakeProvider.calls).toHaveLength(1);
  });
});

describe("② 프롬프트 계약", () => {
  test("요청·보드·기준 시각·출력 형식이 들어가고, 다듬기면 현재 양식을 글자 그대로 옮기라고 한다", async () => {
    fakeProvider.reply(survey(FIXED));
    await run(
      { writeMode: "refine", boardName: "[시험] 3반", currentTitle: "옛 활동", currentFields: [{ label: "옛 문항", type: "text" }] },
      "마감만 금요일로 바꿔 줘"
    );
    const prompt = fakeProvider.userText(0);
    expect(prompt).toContain("## 교사 요청\n마감만 금요일로 바꿔 줘");
    expect(prompt).toContain("## 보드\n[시험] 3반");
    expect(prompt).toContain("## 기준 시각 (Asia/Seoul)");
    expect(prompt).toContain("현재 값을 글자 그대로 옮기세요");
    expect(prompt).toContain('"label":"옛 문항"');
    expect(prompt).toContain("<<<JSON>>>");
  });
});

describe("③ 잘못된 입력·응답·오류", () => {
  test("쓸 정보가 없으면 모델을 부르지 않고 400", async () => {
    await expect(run({}, "")).rejects.toMatchObject({ status: 400 });
    await expect(run({ writeMode: "refine" }, "")).rejects.toMatchObject({ status: 400 });
    expect(fakeProvider.calls).toHaveLength(0);
  });

  test("형식을 못 읽거나 필드가 없으면 502", async () => {
    fakeProvider.reply("활동입니다");
    await expect(run()).rejects.toMatchObject({ status: 502, message: "활동 초안 형식을 해석하지 못했습니다. 다시 시도해 주세요." });
    fakeProvider.reply(wrap({ title: "빈 활동", fields: [] }));
    await expect(run()).rejects.toMatchObject({ status: 502, code: "AI_EMPTY_RESPONSE" });
  });

  test("설문 문항이 겹치면 한 번 고쳐 쓰게 하고 나아진 초안을 받는다", async () => {
    fakeProvider.reply(survey(DUP)).reply(survey(FIXED));
    const out = await run({ formType: "survey" }, "수업 만족도 설문 만들어 줘");
    expect(fakeProvider.calls).toHaveLength(2);
    expect(fakeProvider.calls[1].messages[2].content).toContain("만든 설문을 다시 보세요.");
    expect(out.draft.fields.map((f) => f.label)).toEqual(FIXED);
  });

  test("고친 초안이 문항을 줄이면 처음 초안을 쓴다", async () => {
    fakeProvider.reply(survey(DUP)).reply(survey(["수업 전반에 만족한다"]));
    const out = await run({ formType: "survey" }, "수업 만족도 설문 만들어 줘");
    expect(out.draft.fields.map((f) => f.label)).toEqual(DUP);
  });

  test("제공자 오류는 오류 코드를 붙여 그대로 던진다", async () => {
    fakeProvider.fail(Object.assign(new Error("boom"), { status: 401 }));
    await expect(run()).rejects.toMatchObject({ status: 401, code: "AI_INVALID_API_KEY" });
    expect(logAIUsage).toHaveBeenCalledWith("test", expect.objectContaining({ success: false, errorCode: "AI_INVALID_API_KEY" }));
  });
});

describe("④ 사용량 합산", () => {
  test("고쳐 쓰기 호출까지 더해 성공 기록에 남긴다", async () => {
    fakeProvider.reply(survey(DUP), usage(4)).reply(survey(FIXED), usage(5));
    const out = await run({ formType: "survey" }, "수업 만족도 설문 만들어 줘");
    expect(out.tokenUsage).toEqual(usage(9));
    expect(logAIUsage).toHaveBeenCalledWith("test", expect.objectContaining({ success: true, tokenUsage: usage(9) }));
  });
});

describe("퀴즈 정답(2026-12-26 스킬 측정: 정답 없는 퀴즈)", () => {
  const quiz = (answers) => wrap({ title: "상태 변화 퀴즈", fields: answers.map((correctAnswer, i) => ({ label: `${i + 1}번`, type: "radio", options: ["융해", "응고"], ...(correctAnswer ? { correctAnswer } : {}) })), settings: { quizMode: true } });
  const ask = () => run({ formType: "quiz" }, "상태 변화 퀴즈 2문항 만들어 줘");

  test("문항마다 잡을 실수를 먼저 정하게 하고, 저장되는 문항이 아니라 답에서 보인다", async () => {
    const fields = ["얼음이 녹는 동안 온도가 계속 오른다고 여기는지", "김을 수증기로 여기는지"].map((checks, i) => ({ checks, label: `${i + 1}번`, type: "radio", options: ["가", "나"], correctAnswer: "가" }));
    fakeProvider.reply(wrap({ title: "상태 변화 퀴즈", fields, settings: { quizMode: true } }));
    const out = await ask();
    expect(fakeProvider.userText(0)).toContain('label보다 먼저 "checks"');
    expect(out.text).toContain("문항마다 살피는 것\n- 1번: 얼음이 녹는 동안 온도가 계속 오른다고 여기는지\n- 2번: 김을 수증기로 여기는지");
    expect(JSON.stringify(out.draft)).not.toContain("여기는지");
  });


  test("정답과 배점을 적으라고 하고, 배점이 없으면 1점으로 둔다", async () => {
    fakeProvider.reply(quiz(["융해", "응고"]));
    const out = await ask();
    expect(fakeProvider.userText(0)).toContain('"correctAnswer"');
    expect(fakeProvider.calls).toHaveLength(1);
    expect(out.draft.fields.map((f) => [f.correctAnswer, f.points])).toEqual([["융해", 1], ["응고", 1]]);
  });

  test("정답이 빠졌으면 한 번 고쳐 쓰게 하고, 그래도 없으면 어느 문항인지 알린다", async () => {
    fakeProvider.reply(quiz(["융해", ""])).reply(quiz(["융해", "응고"]));
    expect((await ask()).draft.fields[1].correctAnswer).toBe("응고");
    fakeProvider.reset();
    fakeProvider.reply(quiz(["융해", ""])).reply(quiz(["융해", "기화"]));
    const out = await ask();
    expect(out.text).toContain("정답을 정하지 못한 문항");
    expect(out.text).toContain("「2번」");
  });
});
