/**
 * 문서 초안 실행기(executeDocumentDraftSkill) 특성 시험(#873).
 * 커널 추출(#874) 전에 지금 동작을 고정한다. 전체 문자열 스냅샷은 쓰지 않는다.
 */
jest.mock("../../src/services/aiProvider.js", () =>
  require("../helpers/fakeProvider.js").mockAiProviderModule()
);
jest.mock("../../src/services/aiUsage.js", () => ({ logAIUsage: jest.fn() }));

import { executeDocumentDraftSkill } from "../../src/services/aiSkills.js";
import { logAIUsage } from "../../src/services/aiUsage.js";
import { fakeProvider } from "../helpers/fakeProvider.js";
import { academy } from "../fixtures/approvalForm.js";

const run = (context = {}, message = "12월 학부모 상담 주간 안내문을 써 줘") =>
  executeDocumentDraftSkill({
    academyId: "test",
    user: { _id: "u1", userId: "teacher01" },
    academy: academy(),
    season: null,
    school: null,
    context,
    message,
  });

const usage = (n) => ({ promptTokens: n, candidatesTokens: n, thoughtsTokens: 0, totalTokens: 2 * n });
const reply = (title, content) => `<<<TITLE>>>\n${title}\n<<<CONTENT>>>\n${content}\n<<<END>>>`;

beforeEach(() => {
  fakeProvider.reset();
  logAIUsage.mockClear();
});

describe("① 정상", () => {
  test("제목·본문을 나눠 문서 초안으로 돌려준다", async () => {
    fakeProvider.reply(reply("상담 주간 안내", "# 상담 주간\n- 일시: (선생님이 채움)"));
    const out = await run({ docType: "notice", boardName: "[시험] 공지" });
    expect(out.skill).toBe("document-draft");
    expect(out.draft).toEqual({
      kind: "document",
      writeMode: "create",
      docType: "notice",
      title: "상담 주간 안내",
      content: "# 상담 주간\n- 일시: (선생님이 채움)",
    });
    expect(out.text).toMatch(/^「상담 주간 안내」 .+ 초안을 만들었습니다\.\n\n.+비워 둔 칸이 있습니다: 일시\./); // 빈칸은 문서에서 읽어 알린다
    expect(fakeProvider.calls).toHaveLength(1);
  });

  test("제목이 비면 본문 첫 줄을 제목으로 쓰고, 다듬기면 다듬었다고 알린다", async () => {
    fakeProvider.reply(reply("", "## 첫 줄 제목\n본문"));
    const out = await run({ writeMode: "refine", currentContent: "옛 본문" }, "");
    expect(out.draft).toMatchObject({ writeMode: "refine", docType: "", title: "첫 줄 제목" });
    expect(out.text).toBe("「첫 줄 제목」 문서를 다듬었습니다.");
  });
});

describe("② 프롬프트 계약", () => {
  test("요청·보드·현재 문서·출력 형식 마커가 프롬프트에 들어간다", async () => {
    fakeProvider.reply(reply("t", "c"));
    await run({ boardName: "[시험] 공지", currentTitle: "옛 제목", currentContent: "옛 본문" });
    const prompt = fakeProvider.userText(0);
    expect(prompt).toContain("## 교사 요청\n12월 학부모 상담 주간 안내문을 써 줘");
    expect(prompt).toContain("## 보드\n[시험] 공지");
    expect(prompt).toContain("제목: 옛 제목");
    expect(prompt).toContain("<<<TITLE>>>");
    expect(prompt).toContain("(선생님이 채움)");
    expect(fakeProvider.calls[0]).toMatchObject({ provider: "openai", model: "gpt-4o-mini", apiKey: "sk-test" });
    expect(fakeProvider.calls[0].systemInstruction).toContain("<<<TITLE>>>");
  });

  test("다듬기 프롬프트는 새 초안 규칙 대신 다듬기 역할을 쓴다", async () => {
    fakeProvider.reply(reply("t", "c"));
    await run({ writeMode: "refine", currentContent: "옛 본문" }, "");
    const prompt = fakeProvider.userText(0);
    expect(prompt).toContain("역할: 기존 문서를 요청대로 고친");
    expect(prompt).toContain("요청이 가리키는 부분만 고치고"); // 부탁한 곳만(#2595)
    expect(prompt).toContain("「(선생님이 채움)」"); // 다듬기도 지어내지 않는다(#2595)
    expect(prompt).not.toContain("역할: 요청·자료를 바탕으로 새 문서");
    expect(prompt).toContain("## 교사 요청\n(없음)");
  });
});

describe("③ 잘못된 입력·응답·오류", () => {
  test("새로 쓸 내용도, 다듬을 본문도 없으면 모델을 부르지 않고 400", async () => {
    await expect(run({}, "")).rejects.toMatchObject({ status: 400, message: "초안에 쓸 정보를 입력하거나 파일을 첨부해 주세요." });
    await expect(run({ writeMode: "refine" }, "")).rejects.toMatchObject({ status: 400 });
    expect(fakeProvider.calls).toHaveLength(0);
  });

  test("본문이 빈 응답은 한 번 다시 받고, 또 비면 502 EMPTY_RESPONSE, 실패 사용량을 남긴다", async () => {
    fakeProvider.reply(reply("제목만", ""), usage(3));
    fakeProvider.reply(reply("제목만", ""), usage(3));
    await expect(run()).rejects.toMatchObject({ status: 502, code: "AI_EMPTY_RESPONSE" });
    expect(logAIUsage).toHaveBeenCalledWith("test", expect.objectContaining({ success: false, errorCode: "AI_EMPTY_RESPONSE" }));
    expect(logAIUsage.mock.calls.at(-1)[1].tokenUsage.totalTokens).toBe(usage(3).totalTokens * 2);
  });

  test("다시 받은 본문이 있으면 그것을 쓴다", async () => {
    fakeProvider.reply(reply("제목만", ""), usage(3));
    fakeProvider.reply(reply("평가지", "1번 문제"), usage(4));
    expect((await run()).draft.content).toBe("1번 문제");
  });

  test("제공자 오류는 오류 코드를 붙여 그대로 던진다", async () => {
    fakeProvider.fail(Object.assign(new Error("boom"), { status: 401 }));
    await expect(run()).rejects.toMatchObject({ status: 401, code: "AI_INVALID_API_KEY" });
  });
});

describe("④ 사용량", () => {
  test("한 번 부른 사용량을 돌려주고 성공 기록에 남긴다", async () => {
    fakeProvider.reply(reply("t", "c"), usage(7));
    const out = await run();
    expect(out.tokenUsage).toEqual(usage(7));
    expect(logAIUsage).toHaveBeenCalledWith("test", expect.objectContaining({ success: true, tokenUsage: usage(7) }));
  });
});
