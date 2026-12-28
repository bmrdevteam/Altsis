/**
 * 「문서」 스킬이 열린 문서의 디자인을 지키는지: AI에는 번호 붙은 글만 가고, 답에는 디자인이 다시 입혀진다.
 */
jest.mock("../../src/services/aiProvider.js", () => require("../helpers/fakeProvider.js").mockAiProviderModule());
jest.mock("../../src/services/aiUsage.js", () => ({ logAIUsage: jest.fn() }));

import { executeDocumentDraftSkill } from "../../src/services/aiSkills.js";
import { readDesign } from "../../src/services/docDesign/index.js";
import { fakeProvider } from "../helpers/fakeProvider.js";
import { academy } from "../fixtures/approvalForm.js";
import { DESIGNED, HEADING, WRITTEN } from "../fixtures/designedDocument.js";

const reply = (content) => fakeProvider.reply(`<<<TITLE>>>\n물길 따라 걷기\n<<<CONTENT>>>\n${content}\n<<<END>>>`);
const run = (message, context = {}) =>
  executeDocumentDraftSkill({
    academyId: "test", user: { _id: "u1" }, academy: academy(), season: null, school: null, message,
    context: { writeMode: "refine", currentContent: DESIGNED, docLook: "auto", ...context },
  });

beforeEach(() => fakeProvider.reset());

test.each(["refine", "create"])("디자인이 있는 문서를 열고 %s 하면 색 대신 번호를 보내고 디자인을 되씌운다", async (writeMode) => {
  reply(WRITTEN);
  const { draft } = await run("이 양식의 스타일을 유지하면서 환경 수업 계획안으로 만들어 주세요!", { writeMode });
  expect(fakeProvider.userText()).toContain("[[6]]\n| 차시 | 활동 |");
  expect(fakeProvider.userText()).not.toMatch(/#7a1f5c|스타일 입힌 문서/);
  expect(draft.dressed).toContain(HEADING(3, "준비물"));
  expect(draft.dressed).toContain("background-color: #fbeef6");
  expect(draft.content).toContain("## 3. 준비물");
  expect(draft.content).not.toMatch(/\[\[|style=/);
});

test("제목이 이미 새 주제여도 본문을 보고 새로 쓰라고 일러 준다", async () => {
  reply(WRITTEN);
  await run("환경 수업 계획안으로 만들어 주세요!", { currentTitle: "환경 수업 계획안" });
  expect(fakeProvider.userText()).toContain("제목이 이미 새 주제여도");
});

test("답이 지금 문서 그대로면 한 번 다시 쓰게 하고, 두 번의 사용량을 더한다", async () => {
  const { outline } = readDesign(DESIGNED);
  reply(outline.replace("- 관찰을 적는다", "- (선생님이 채움)")); // 값만 비운 것은 고친 것이 아니다
  reply(WRITTEN);
  const { draft, tokenUsage } = await run("환경 수업 계획안으로 만들어 주세요!", { currentTitle: "환경 수업 계획안" });
  expect(fakeProvider.calls).toHaveLength(2);
  expect(fakeProvider.userText(1)).toContain("바뀐 것이 없습니다");
  expect(tokenUsage.totalTokens).toBe(4);
  expect(draft.content).toContain("하천의 생물을 찾는다");
  expect(draft.dressed).toContain(HEADING(3, "준비물"));
});

test("두 번째 답도 그대로면 더 묻지 않는다", async () => {
  const { outline } = readDesign(DESIGNED);
  reply(outline);
  reply(outline);
  await run("틀린 곳이 있으면 고쳐 줘");
  expect(fakeProvider.calls).toHaveLength(2);
});

test("디자인을 빼 달라면 AI가 0번으로 답하고 글만 준다", async () => {
  reply("[[0]]\n## 목표\n\n- 찾는다");
  expect((await run("디자인은 빼고 글만 줘")).draft).not.toHaveProperty("dressed");
});

test("선생님이 스타일을 고른 새 글은 그 스타일을 따른다", async () => {
  reply("## 목표");
  await run("가정통신문 써 줘", { writeMode: "create", docLook: "ink" });
  expect(fakeProvider.userText()).toContain("스타일 입힌 문서");
});

test("꾸밈이 없는 문서는 전과 같다", async () => {
  reply("- 정한 것");
  const { draft } = await run("다듬어 줘", { currentContent: "- 정한것" });
  expect(fakeProvider.userText()).not.toContain("## 디자인");
  expect(draft).not.toHaveProperty("dressed");
});

test("설정 카드에서 지침을 모두 껐으면 학교 기본 지침을 찾지 않는다", async () => {
  const { resolveLibraryGuidelines } = require("../../src/services/aiDrafts/kernel/guidelines.js");
  // 학교 DB가 없는 시험이라, 찾으려 했으면 여기서 던진다
  await expect(resolveLibraryGuidelines("test", { _id: "s1", aiConfig: { skills: { "document-draft": { libraryItemIds: ["g1"] } } } }, null, "document-draft", { guidelineItemIds: [], guidelinesOff: true })).resolves.toEqual(expect.any(String));
});
