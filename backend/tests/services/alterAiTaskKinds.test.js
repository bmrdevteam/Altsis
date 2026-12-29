/**
 * AI 작업 요청의 넓힌 일: 스킬 길(모델 자리 붙잡기·답으로 다시 돌리기), 그림, 웹 조사, 이름 별칭.
 */
import { generateText } from "../../src/services/aiProvider.js";
import { captureFirstCall, ModelCallCaptured, replyWith, withModelStandIn } from "../../src/services/modelStandIn.js";
import { buildKindRequest, kindLabel, readKindAnswer } from "../../src/services/alterAiTaskKinds.js";
import { hideOutgoing, restoreAliases } from "../../src/alter/aiTask/contract.js";
import { peopleList } from "../../src/alter/aiTask/people.js";

const PEOPLE = peopleList([{ name: "김철수", userId: "chulsoo01", role: "student" }]);
import { readImageAnswer, readResearchAnswer, skillAnswerBody } from "../../src/alter/aiTask/kinds.js";

const FORMAT = "## 출력 형식\n<<<FIELD f1 type=textarea>>>\n내용\n<<<END_FIELD>>>";

/** 스킬 대역: 모델을 한 번 부르고 그 답을 초안으로 돌려준다(실제 스킬처럼 aiProvider를 지난다). */
const fakeSkill = (calls) => async (args) => {
  calls.push(args);
  const { text } = await generateText({ provider: "openai", apiKey: "k", systemInstruction: "You are Alter, a form-response drafting assistant.", messages: [{ role: "user", content: `김철수 학생 상담 기록을 써 주세요.\n${FORMAT}` }] });
  return { skill: args.skill, text: "응답 초안을 만들었어요.", draft: { kind: "form-response", byField: { f1: text } }, confirmation: { id: "c1" } };
};

describe("model stand-in seam", () => {
  test("captures the call the skill would send, without calling a model", async () => {
    let caught = null;
    try {
      await withModelStandIn(captureFirstCall(), () => generateText({ provider: "openai", apiKey: "k", systemInstruction: "역할", messages: [{ role: "user", content: "자료" }] }));
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(ModelCallCaptured);
    expect(caught.call).toEqual({ systemInstruction: "역할", messages: [{ role: "user", content: "자료" }] });
  });

  test("replays an answer in the model's place; outside the scope nothing changes", async () => {
    const out = await withModelStandIn(replyWith("바깥 답"), () => generateText({ provider: "openai", apiKey: "k", messages: [] }));
    expect(out.text).toBe("바깥 답");
    expect(out.tokenUsage).toBeNull();
  });
});

describe("names", () => {
  test("aliases are stable, longest names first, and restored", () => {
    const aliases = {};
    const two = peopleList([{ name: "김철수", role: "student" }, { name: "김철수민", role: "student" }]);
    const a = hideOutgoing("김철수와 김철수민, 다시 김철수", two, aliases);
    expect(a.text).toBe("학생1와 학생2, 다시 학생1");
    expect(restoreAliases("학생2·학생1", a.aliases)).toBe("김철수민·김철수");
  });
});

describe("skill kinds", () => {
  const base = { academyId: "a1", user: { _id: "u1" }, seasonId: "s1", history: [], said: "상담 기록 써 줘", code: "K7Q2M", people: PEOPLE };

  test("「AI로 고치기」 on a response draft runs the skill in refine with the draft values as the current answer", async () => {
    const calls = [];
    const mode = { kind: "response", draftValues: { f1: "병원비 지출 결의" } };
    await buildKindRequest({ ...base, kind: "response", mode, message: "금액을 3만 원으로", context: { formId: "f", currentResponses: { f2: "그대로" } } }, { runSkill: fakeSkill(calls) });
    expect(calls[0].context).toMatchObject({ writeMode: "refine", currentResponses: { f1: "병원비 지출 결의", f2: "그대로" } });
    const plain = [];
    await buildKindRequest({ ...base, kind: "response", mode: { kind: "response", draftValues: ["x"] }, message: "m", context: {} }, { runSkill: fakeSkill(plain) });
    expect(plain[0].context.writeMode).toBeUndefined();
  });

  test("the request carries the skill's own role, material and output format, names aliased", async () => {
    const calls = [];
    const out = await buildKindRequest({ ...base, kind: "response", mode: { kind: "response" }, message: "상담 기록 써 줘", context: { formId: "f" } }, { runSkill: fakeSkill(calls) });
    expect(calls[0]).toMatchObject({ skill: "form-response-draft", context: { formId: "f", aiTaskHandoff: true } });
    expect(out.aiTask.files).toEqual([]);
    const rules = out.aiTask.text;
    expect(rules).toContain("You are Alter, a form-response drafting assistant.");
    expect(rules).toContain("<<<FIELD f1 type=textarea>>>");
    expect(rules).toContain("학생1 학생 상담 기록");
    expect(rules).not.toContain("김철수");
    expect(out.replay).toMatchObject({ skill: "form-response-draft", seasonId: "s1", aliases: { 김철수: "학생1" } });
    expect(out.masked).toBe(1);
  });

  test("the answer runs the same skill with the answer in the model's place, names restored", async () => {
    const calls = [];
    const replay = { skill: "form-response-draft", seasonId: "s1", context: { formId: "f", aiTaskHandoff: true }, message: "상담 기록 써 줘", aliases: { 김철수: "학생1" } };
    const out = await readKindAnswer({ ...base, task: { kind: "response", title: "응답" }, text: "[Altsis #K7Q2M]\n<<<FIELD f1 type=textarea>>>\n학생1은 성실해요.\n<<<END_FIELD>>>", replay, conversationId: "c9" }, { runSkill: fakeSkill(calls) });
    expect(calls[0].context.conversationId).toBe("c9");
    expect(out.result.draft).toMatchObject({ source: "aiTask", byField: { f1: "<<<FIELD f1 type=textarea>>>\n김철수은 성실해요.\n<<<END_FIELD>>>" } });
    expect(out.result.confirmation).toEqual({ id: "c1" });
    expect(out.result.text).toMatch(/^AI가 쓴 응답 초안을 받았어요\./);
  });

  test("a skill that wraps the capture in its own error still yields the request; other errors pass through", async () => {
    const wrapping = async () => {
      try {
        await generateText({ provider: "openai", apiKey: "k", systemInstruction: "양식 역할", messages: [{ role: "user", content: "양식 자료" }] });
      } catch {
        throw Object.assign(new Error("GENERATION_FAILED"), { status: 502 });
      }
    };
    const out = await buildKindRequest({ ...base, kind: "form", mode: { kind: "form", formType: "timetable" }, message: "시간표", context: {} }, { runSkill: wrapping });
    expect(out.aiTask.text).toContain("양식 자료");
    expect(out.aiTask.text).toContain("## 학교 지침\n양식 역할");
    expect(out.aiTask.formType).toBe("timetable");
    const denied = async () => {
      throw Object.assign(new Error("PERMISSION_DENIED"), { status: 403 });
    };
    await expect(buildKindRequest({ ...base, kind: "form", mode: { kind: "form" }, message: "m", context: {} }, { runSkill: denied })).rejects.toThrow("PERMISSION_DENIED");
  });

  test("a skill that needs no model returns its own result; form kinds carry the chosen type", async () => {
    const out = await buildKindRequest({ ...base, kind: "form", mode: { kind: "form", formType: "print" }, message: "성적표", context: {} }, { runSkill: async (args) => ({ text: "고르는 칸만 바꿨어요.", ctx: args.context }) });
    expect(out.direct.ctx.formType).toBe("print");
    expect(kindLabel("form", "syllabus")).toBe("학습계획서 양식");
  });

  test("skill errors come back as a message, not a crash; missing replay is explained", async () => {
    const boom = async () => {
      throw Object.assign(new Error("양식 초안 형식을 해석하지 못했습니다. 다시 시도해 주세요."), { status: 502 });
    };
    const replay = { skill: "form-draft", seasonId: "s1", context: {}, message: "m", aliases: {} };
    expect((await readKindAnswer({ ...base, task: { kind: "form" }, text: "x", replay }, { runSkill: boom })).error).toBeTruthy();
    expect((await readKindAnswer({ ...base, task: { kind: "form" }, text: "x" })).error).toContain("다시 읽을 재료");
    expect(await readKindAnswer({ ...base, task: { kind: "document" }, text: "x" })).toBeNull();
  });
});

describe("image and research", () => {
  test("research keeps the body and counts unique sources", () => {
    const read = readResearchAnswer("[Altsis #K7Q2M]\n과천과학관은 1월 단체 예약을 받아요.\n\n출처\nhttps://www.sciencecenter.go.kr/a.\nhttps://www.sciencecenter.go.kr/a\nhttps://www.korea.kr/b");
    expect(read.sources).toEqual(["https://www.sciencecenter.go.kr/a", "https://www.korea.kr/b"]);
    expect(read.read).toBe("출처 2곳");
    expect(read.body.startsWith("과천과학관")).toBe(true);
  });

  test("image: type and size are checked, and a good image is stored as the answer's picture", async () => {
    expect(readImageAnswer("data:image/gif;base64,R0lG", 10).error).toContain("PNG");
    expect(readImageAnswer(`data:image/png;base64,${Buffer.alloc(20).toString("base64")}`, 10).error).toContain("너무 커요");
    const stored = [];
    const out = await readKindAnswer(
      { academyId: "a1", user: { _id: "u1" }, task: { kind: "image", title: "머리 그림" }, image: `data:image/png;base64,${Buffer.from("png").toString("base64")}` },
      { storeImage: async (args) => (stored.push(args), { ok: true, key: "a1/alter/generated/u1/x.png", url: "https://f/x.png", mimeType: "image/png" }) }
    );
    expect(stored[0].bytes.toString()).toBe("png");
    expect(out.result.images).toEqual([{ key: "a1/alter/generated/u1/x.png", url: "https://f/x.png", mimeType: "image/png", alt: "머리 그림" }]);
  });

  test("image and research requests need no skill; they carry the open screen, names masked", async () => {
    const base = { academyId: "a1", user: { _id: "u1" }, seasonId: "s1", history: [], message: "m", context: {}, code: "K7Q2M", people: PEOPLE };
    const img = await buildKindRequest({ ...base, kind: "image", mode: { kind: "image" }, said: "겨울 방학 머리 그림" });
    expect(img.aiTask.text).toContain("겨울 방학 머리 그림");
    expect(img.aiTask.files).toEqual([]);
    const chatSnapshot = { summary: "캘린더", items: [{ title: "김철수 상담", fields: { 날짜: "12-22" } }], totalCount: 1 };
    const web = await buildKindRequest({ ...base, kind: "research", mode: { kind: "research" }, said: "실내 체험학습 장소", context: { label: "캘린더", chatSnapshot } });
    expect(web.aiTask.text).toContain("[Altsis #K7Q2M]");
    expect(web.aiTask.text).toContain("### 이 화면: 캘린더");
    expect(web.aiTask.text).not.toContain("김철수");
    expect(web.masked).toBeGreaterThan(0);
  });

  test("a skill whose captured call carries no material makes no request and says what is missing", async () => {
    const empty = async () => generateText({ provider: "openai", apiKey: "k", systemInstruction: "역할", messages: [] });
    const base = { academyId: "a1", user: { _id: "u1" }, seasonId: "s1", history: [], said: "시간표", code: "K7Q2M", people: [] };
    const out = await buildKindRequest({ ...base, kind: "form", mode: { kind: "form" }, message: "m", context: {} }, { runSkill: empty });
    expect(out.direct.text).toContain("빠진 것: 자료");
    expect(out.aiTask).toBeUndefined();
  });
});

describe("스킬 길 받은 글(2026-12-22 #DPNVR)", () => {
  test("요청은 출력 형식을 코드 블록 하나에 담아 달라 하고, 받은 글은 그 안쪽만 읽는다", () => {
    expect(skillAnswerBody("[Altsis #AB12C]\n여기 있어요.\n```text\n<<<FIELD f1 type=text>>>\n가\n<<<END_FIELD>>>\n```\n끝")).toBe("<<<FIELD f1 type=text>>>\n가\n<<<END_FIELD>>>");
    expect(skillAnswerBody("[Altsis #AB12C]\n<<<FIELD f1 type=text>>>\n가\n<<<END_FIELD>>>")).toBe("<<<FIELD f1 type=text>>>\n가\n<<<END_FIELD>>>");
  });
});
