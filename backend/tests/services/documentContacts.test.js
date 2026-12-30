/**
 * 문서를 다듬거나 새로 쓸 때의 연락처: 바깥 AI에는 가려서 가고, 원래 있던 것은 초안에 그대로 남고, 지어낸 것은 가린다.
 * 모델을 부르는 길(aiProvider)은 진짜이고, 네트워크만 가짜다.
 */
jest.mock("../../src/services/aiUsage.js", () => ({ logAIUsage: jest.fn() }));

import { executeDocumentDraftSkill } from "../../src/services/aiSkills.js";
import { hideStrangeContacts } from "../../src/services/aiDrafts/kernel/index.js";
import { academy } from "../fixtures/approvalForm.js";
import { DESIGNED } from "../fixtures/designedDocument.js";

const [PHONE, MAIL] = ["010-1234-5678", "camp@school.kr"];
const original = global.fetch;
let sent;
/** 모델이 받은 글을 보고 답을 만든다 */
const model = (answerOf) => {
  sent = [];
  global.fetch = jest.fn(async (_url, { body }) => {
    const { messages } = JSON.parse(body);
    const content = messages.at(-1).content;
    const seen = typeof content === "string" ? content : content.map(({ text = "" }) => text).join("\n");
    sent.push(body);
    return { ok: true, body: new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: answerOf(seen) } }] })}\n\ndata: [DONE]\n\n`).body };
  });
};
const run = (message, context) =>
  executeDocumentDraftSkill({ academyId: "test", user: { _id: "u1" }, academy: academy(), season: null, school: null, message, context: { docLook: "none", ...context } });
const whole = (content) => `<<<TITLE>>>\n캠프 안내\n<<<CONTENT>>>\n${content}\n<<<END>>>`;
const openText = (seen) => seen.split("본문:\n")[1].split("\n\n## 출력 형식")[0];

afterEach(() => {
  global.fetch = original;
});

test("짧은 문서를 다듬어도 원래 있던 전화번호와 메일이 남고, 바깥 AI는 그 값을 보지 못한다", async () => {
  model((seen) => whole(openText(seen).replace("12월 20일", "12월 22일")));
  const text = `겨울 캠프는 12월 20일입니다.\n\n문의: ${PHONE}, ${MAIL}(담당 교사)`;
  const { draft } = await run("날짜를 12월 22일로 바꿔 줘", { writeMode: "refine", currentContent: text });
  expect(draft.content).toBe(text.replace("20일", "22일"));
  expect(sent.join("")).not.toMatch(/1234-5678|camp@school/);
  expect(sent.join("")).toContain("[연락처1]");
});

test("디자인이 있는 문서의 고친 덩어리에도 번호가 남는다", async () => {
  model((seen) => whole(openText(seen).replace("문의", "묻는 곳")));
  const { draft } = await run("문의를 묻는 곳으로 바꿔 줘", { writeMode: "refine", currentContent: `${DESIGNED}\n\n문의 ${PHONE}` });
  expect(draft.content).toContain(`묻는 곳 ${PHONE}`);
  expect(draft.dressed).toContain(`묻는 곳 ${PHONE}`);
  expect(sent.join("")).not.toContain("1234-5678");
});

test("새 글에도 요청에 적어 준 번호는 남고, 지어낸 번호와 메일은 가린다", async () => {
  model(() => whole("문의: [연락처1]\n보건실: 010-7777-8888, nurse@made.up"));
  const { draft } = await run(`캠프 안내문을 써 줘. 문의는 ${PHONE}`, { writeMode: "create" });
  expect(draft.content).toBe(`문의: ${PHONE}\n보건실: [연락처], [이메일]`);
});

test("적는 법만 다른 번호는 준 번호로 본다", () => {
  expect(hideStrangeContacts("문의(010-1234-5678), 01012345678", "담당 01012345678")).toBe("문의(010-1234-5678), 01012345678");
  expect(hideStrangeContacts("문의 010-1234-5679", "담당 010-1234-5678")).toBe("문의 [연락처]");
});
