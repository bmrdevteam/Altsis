/**
 * 문서 초안에 스타일 입히기: 규칙을 붙이는 때, 답 읽기, 이어서 고치기.
 */
jest.mock("../../src/services/aiProvider.js", () => require("../helpers/fakeProvider.js").mockAiProviderModule());
jest.mock("../../src/services/aiUsage.js", () => ({ logAIUsage: jest.fn() }));

import { executeDocumentDraftSkill } from "../../src/services/aiSkills.js";
import { fakeProvider } from "../helpers/fakeProvider.js";
import { academy } from "../fixtures/approvalForm.js";

const LETTER = {
  look: "dancheong", title: "학부모 총회에 모십니다", kicker: "가정통신문", meta: ["교무부"],
  blocks: [
    { kind: "text", text: "**안녕하십니까.**", color: "red" },
    { kind: "facts", rows: [["장소", "강당"], ["일시", ""]] },
    { kind: "table", head: ["시간", "내용"], rows: [["14:00", "인사"], ["15:00"]] },
    { kind: "slip", title: "회신서", rows: [["학생", "(      )학년   이름 (        )"]] },
    { kind: "html", text: "<script>" },
  ],
};
const PLAIN = "<<<TITLE>>>\n회의록\n<<<CONTENT>>>\n- 정한 것\n<<<END>>>";
const run = (context = {}, message = "학부모 총회 가정통신문. 장소는 강당, 14:00 인사, 15:00") =>
  executeDocumentDraftSkill({ academyId: "test", user: { _id: "u1" }, academy: academy(), season: null, school: null, context, message });

beforeEach(() => fakeProvider.reset());

test("스타일을 보내지 않는 화면에는 규칙을 싣지 않고, JSON을 내용으로 읽지도 않는다", async () => {
  fakeProvider.reply(PLAIN);
  expect((await run()).draft).not.toHaveProperty("look");
  expect(fakeProvider.userText()).not.toContain("스타일 입힌 문서");
});

test("알아서이면 AI가 스타일을 고른다. 칸은 정한 모양으로만 받는다", async () => {
  fakeProvider.reply(JSON.stringify(LETTER));
  const { draft } = await run({ docLook: "auto" });
  expect(fakeProvider.userText()).toContain("- dancheong (단청)");
  expect(draft).toMatchObject({ kind: "document", title: LETTER.title, look: "dancheong", skipped: ["5번째 칸(html)"], numbers: [] });
  expect(draft.doc.blocks).toEqual([
    { kind: "text", text: "**안녕하십니까.**" },
    { kind: "facts", rows: [["장소", "강당"], ["일시", ""]] },
    { kind: "table", head: ["시간", "내용"], rows: [["14:00", "인사"], ["15:00", ""]], widths: [0, 0] },
    { kind: "slip", lead: "", ask: "", title: "회신서", rows: [["학생", "(      )학년   이름 (        )"]] },
  ]);
  expect(draft.content).toContain("| 14:00 | 인사 |");
});

test("알아서여도 꾸밀 글이 아니면 그냥 글로 받는다", async () => {
  fakeProvider.reply(PLAIN);
  const { draft } = await run({ docLook: "auto" }, "회의록 정리해 줘");
  expect(draft).toMatchObject({ title: "회의록", content: "- 정한 것" });
  expect(draft).not.toHaveProperty("doc");
});

test("고른 스타일은 AI가 바꾸지 못한다", async () => {
  fakeProvider.reply(JSON.stringify(LETTER));
  expect((await run({ docLook: "ink" })).draft.look).toBe("ink");
});

test("스타일 문서를 다듬을 때는 그 내용을 싣고, 말하지 않으면 스타일이 그대로다", async () => {
  fakeProvider.reply(JSON.stringify({ ...LETTER, look: "" }));
  const { draft } = await run({ writeMode: "refine", currentContent: "총회", docBase: { look: "apricot", doc: LETTER } }, "장소를 강당으로");
  expect(fakeProvider.userText()).toContain('{"look":"apricot","kicker":"가정통신문"');
  expect(draft).toMatchObject({ writeMode: "refine", look: "apricot" });
});

test("스타일이 없는 문서를 다듬을 때는 스타일을 입히지 않는다", async () => {
  fakeProvider.reply(PLAIN);
  await run({ writeMode: "refine", currentContent: "총회", docLook: "ink" });
  expect(fakeProvider.userText()).not.toContain("스타일 입힌 문서");
});

test("읽을 수 없는 JSON을 문서에 넣지 않는다", async () => {
  fakeProvider.reply('{"look":"ink","blocks":[]}');
  await expect(run({ docLook: "ink" })).rejects.toMatchObject({ code: "AI_EMPTY_RESPONSE" });
});

describe("스타일이 없는 문서의 스타일만 바꿔 달라고 하면", () => {
  const NOTICE = "## 총회 안내\n\n장소는 강당입니다.\n\n- 14:00 인사\n- 15:00 질문";
  const open = { writeMode: "refine", currentContent: NOTICE, docLook: "auto" };
  const STYLED = {
    look: "dancheong", title: "학부모 총회",
    blocks: [{ kind: "heading", text: "총회 안내" }, { kind: "text", text: "장소는 강당입니다." }, { kind: "list", items: ["14:00 인사", "15:00 질문"] }],
  };

  test("그런 요청이라고 답한 뒤에만 칸 규칙을 보여 다시 묻고, 문서에 넣을 수 있는 초안을 준다", async () => {
    fakeProvider.reply("[[RESTYLE]]");
    fakeProvider.reply(JSON.stringify(STYLED));
    const { draft, tokenUsage } = await run(open, "글은 그대로 두고 스타일만 단청으로 바꿔 줘");
    expect(fakeProvider.calls).toHaveLength(2);
    expect(fakeProvider.userText(0)).not.toContain("스타일 입힌 문서");
    expect(fakeProvider.userText(1)).toContain("- dancheong (단청)");
    expect(draft).toMatchObject({ kind: "document", writeMode: "refine", look: "dancheong", skipped: [], numbers: [] });
    expect(tokenUsage.totalTokens).toBe(4);
  });

  test("옮기다 빠진 글은 뺀 것으로 알린다", async () => {
    fakeProvider.reply("[[RESTYLE]]");
    fakeProvider.reply(JSON.stringify({ ...STYLED, blocks: STYLED.blocks.slice(0, 2) }));
    expect((await run(open, "스타일만 바꿔 줘")).draft.skipped).toEqual(["14:00 인사", "15:00 질문"]);
  });

  test("이미 디자인이 있는 문서면 옛 디자인을 다시 입히지 않는다", async () => {
    const green = (text) => `<h2><span style="color: #1f6650">${text}</span></h2>`;
    const currentContent = [green("총회 안내"), `<p style="text-align: center"><span style="color: #1f6650">장소는 강당입니다.</span></p>`, "- 14:00 인사\n- 15:00 질문"].join("\n\n");
    const plain = `<<<TITLE>>>\n총회\n<<<CONTENT>>>\n[[1]]\n## 총회 안내\n\n[[2]]\n장소는 체육관입니다.\n<<<END>>>`;
    fakeProvider.reply(plain);
    expect((await run({ ...open, currentContent }, "장소를 체육관으로")).draft.dressed).toContain("#1f6650");
    fakeProvider.reset();
    fakeProvider.reply("[[RESTYLE]]");
    fakeProvider.reply(JSON.stringify({ ...STYLED, look: "apricot" }));
    const { draft } = await run({ ...open, currentContent }, "글은 그대로 두고 스타일만 살구로 바꿔 줘");
    expect(draft.look).toBe("apricot");
    expect(draft).not.toHaveProperty("dressed");
  });

  test("그림처럼 옮길 수 없는 것이 있는 문서에는 권하지 않는다", async () => {
    fakeProvider.reply(PLAIN);
    await run({ ...open, currentContent: `${NOTICE}\n\n![사진](https://a.b/c.png)` }, "다듬어 줘");
    expect(fakeProvider.userText()).not.toContain("[[RESTYLE]]");
  });
});
