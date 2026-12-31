/**
 * 응답 초안: 빠진 사실은 쓰기 전에 묻는다(2026-12-20 「앞당겨 만들기」, services/alterFormResponseAsk.js).
 */
jest.mock("../../src/services/aiProvider.js", () =>
  require("../helpers/fakeProvider.js").mockAiProviderModule()
);
jest.mock("../../src/services/aiUsage.js", () => ({ logAIUsage: jest.fn() }));

import { executeFormResponseDraftSkill } from "../../src/services/aiSkills.js";
import { SAMPLE_NOTE, answeredMessage, answeredRequest, askAnsweredIn, askFirstReply, asksFirst, asksNothing, readAskFirst } from "../../src/services/alterFormResponseAsk.js";
import { toSkillTurnResult } from "../../src/services/aiDrafts/registry.js";
import { FILING_ASK_TAIL, FILING_SAMPLE_OPTION } from "../../src/alter/tools/lib/filingAsk.js";
import { taskRequest } from "../../src/alter/routing/rules/taskRequest.js";
import { fakeProvider } from "../helpers/fakeProvider.js";
import { academy, approvalContext, goodReply } from "../fixtures/approvalForm.js";

const run = (context, message = "병원비 기안문 만들어 줘") =>
  executeFormResponseDraftSkill({
    academyId: "test",
    user: { _id: "u1", userId: "teacher01" },
    academy: academy(),
    season: null,
    school: null,
    context,
    message,
  });

const ASK_REPLY = "<<<ASK>>>\n- 진료 날짜\n- 청구 금액\n<<<END_ASK>>>";

beforeEach(() => fakeProvider.reset());

describe("묻는 블록 읽기", () => {
  test("글머리를 떼고 5개까지, 블록이 없으면 null", () => {
    expect(readAskFirst(ASK_REPLY)).toEqual(["진료 날짜", "청구 금액"]);
    expect(readAskFirst("<<<FIELD f-title type=text>>>\n제목\n<<<END_FIELD>>>")).toBeNull();
    expect(readAskFirst("<<<ASK>>>\n<<<END_ASK>>>")).toBeNull();
    const many = `<<<ASK>>>\n${[1, 2, 3, 4, 5, 6, 7].map((n) => `${n}. 사실${n}`).join("\n")}\n<<<END_ASK>>>`;
    expect(readAskFirst(many)).toEqual(["사실1", "사실2", "사실3", "사실4", "사실5"]);
  });

  test("묻는 답은 재료 계약과 같은 꼬리·견본 보기를 단다", () => {
    const out = askFirstReply(["진료 날짜"], "지출 기안");
    expect(out.text.endsWith(FILING_ASK_TAIL)).toBe(true);
    expect(out.text).toContain("「지출 기안」");
    expect(out.ask.options.map((o) => o.label)).toEqual([FILING_SAMPLE_OPTION]);
    expect(out.ask.allowText).toBe(true);
  });

  test("바깥 AI 요청이거나 이미 물은 뒤면 묻지 않는다", () => {
    expect(asksFirst({})).toBe(true);
    expect(asksFirst({ aiTaskHandoff: true })).toBe(false);
    expect(asksFirst({ askAnswered: true })).toBe(false);
    expect(askAnsweredIn([{ role: "user", content: "기안" }, { role: "assistant", content: `더 필요해요.\n${FILING_ASK_TAIL}` }])).toBe(true);
    expect(askAnsweredIn([{ role: "assistant", content: "초안을 만들었어요." }])).toBe(false);
  });
});

const STAMP_ASK = "<<<ASK>>>\n- 담당자 이름\n- 부장 이름\n- 교감\n- 교장 성명\n<<<END_ASK>>>";

test("결재선 이름은 물을 사실이 아니다", () => {
  expect(readAskFirst(STAMP_ASK)).toBeNull();
  expect(asksNothing(STAMP_ASK)).toBe(true);
  expect(readAskFirst("<<<ASK>>>\n- 교감 이름\n- 받을 날짜\n- 신청자 이름\n<<<END_ASK>>>")).toEqual(["받을 날짜", "신청자 이름"]);
  expect(asksNothing(ASK_REPLY)).toBe(false);
  expect(asksNothing("<<<FIELD f type=text>>>")).toBe(false);
});

describe("응답 초안 실행기", () => {
  test("결재선 이름만 물으면 묻기 규칙을 빼고 다시 써 초안을 낸다", async () => {
    fakeProvider.reply(STAMP_ASK);
    fakeProvider.reply(goodReply());
    const out = await run(approvalContext(), "교재 24,300원 기안 올려 줘");
    expect(fakeProvider.calls).toHaveLength(2);
    expect(fakeProvider.userText(0)).toContain("## 먼저 묻기");
    expect(fakeProvider.userText(1)).not.toContain("## 먼저 묻기");
    expect(out.ask).toBeUndefined();
    expect(out.draft).toBeTruthy();
  });

  test("먼저 쓰는 턴에서 찾아볼 것이 있으면 묻지 않고 넘긴다", async () => {
    fakeProvider.reply("<<<AGENT>>>");
    expect(await run({ ...approvalContext(), mayPass: true }, "지난번 병원비 기안 보고 써 줘")).toMatchObject({ passed: true, draft: null });
  });

  test("기안문 칸이 요구하는 금액이 요청에 없으면 모델을 부르지 않고 묻는다(시험 서버: 「병원비 기안문 만들어줘」)", async () => {
    const out = await run(approvalContext());
    expect(fakeProvider.calls).toHaveLength(0);
    expect(out.draft).toBeNull();
    expect(out.text).toContain("- 금액");
    expect(out.ask.question).toBe(out.text);
    expect(out.ask.options[0].label).toBe(FILING_SAMPLE_OPTION);
    expect(toSkillTurnResult("form-response-draft", { result: "draft" }, out).ask).toBe(out.ask);
  });

  test("코드가 못 보는 사실은 모델이 판정하고, 규칙은 출력 형식 뒤에 온다", async () => {
    fakeProvider.reply(ASK_REPLY);
    const out = await run(approvalContext(), "교재 24,300원 기안 올려 줘");
    const prompt = fakeProvider.userText(0);
    expect(prompt.indexOf("## 먼저 묻기")).toBeGreaterThan(prompt.indexOf("## 출력 형식"));
    expect(out.draft).toBeNull();
    expect(out.text).toContain("- 진료 날짜");
    expect(fakeProvider.calls).toHaveLength(1);
  });

  test("이미 물은 뒤에는 규칙을 싣지 않고, 블록이 와도 초안으로 읽는다", async () => {
    fakeProvider.reply(goodReply());
    const out = await run({ ...approvalContext(), askAnswered: true }, "12월 10일, 24,300원");
    expect(fakeProvider.userText(0)).not.toContain("## 먼저 묻기");
    expect(out.draft).not.toBeNull();
    expect(out.ask).toBeUndefined();
  });

  test("바깥 AI 요청(handoff)에는 규칙을 싣지 않는다", async () => {
    fakeProvider.reply(goodReply());
    await run({ ...approvalContext(), aiTaskHandoff: true }, "교재 기안 올려 줘");
    expect(fakeProvider.userText(0)).not.toContain("## 먼저 묻기");
  });
});

describe("답만 온 턴은 처음 요청을 잊지 않는다", () => {
  test("taskRequest가 빠진 사실 물음 앞의 요청까지 합친다", () => {
    const history = [
      { role: "user", content: "병원비 기안문 만들어 줘" },
      { role: "assistant", content: `쓸 사실이 더 필요해요.\n- 진료 날짜\n${FILING_ASK_TAIL}` },
    ];
    expect(taskRequest("12월 10일", history)).toBe("병원비 기안문 만들어 줘\n12월 10일");
    expect(answeredMessage("12월 10일", history)).toBe("병원비 기안문 만들어 줘\n12월 10일");
    expect(answeredMessage("12월 10일", [{ role: "assistant", content: "초안을 만들었어요." }])).toBe("12월 10일");
  });
});

describe("#2291 재검증: 답한 뒤 초안은 처음 요청을 잃지 않는다", () => {
  test("모델이 적은 request가 처음 요청보다 길어도 처음 요청을 앞에 붙인다", () => {
    const first = "병원비 기안문 만들어줘\n12월 18일, 3만 원이에요";
    expect(answeredRequest(first, "12월 18일 금액 3만 원으로 결재 요청 초안을 만들어 주세요")).toBe(
      `${first}\n12월 18일 금액 3만 원으로 결재 요청 초안을 만들어 주세요`
    );
    expect(answeredRequest(first, "12월 18일, 3만 원이에요")).toBe(first);
    expect(answeredRequest("", "x")).toBe("x");
  });

  test("견본을 고른 답에는 빈칸 표시 말을 붙인다", () => {
    const out = answeredRequest(`병원비 기안문 만들어줘\n${FILING_SAMPLE_OPTION}`, FILING_SAMPLE_OPTION);
    expect(out.startsWith("병원비 기안문 만들어줘")).toBe(true);
    expect(out.endsWith(SAMPLE_NOTE)).toBe(true);
  });
});
