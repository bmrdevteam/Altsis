/**
 * 긴 문서 다듬기와 점검: 끝까지 읽고, 고치지 않은 곳은 글자 그대로 남는다.
 */
jest.mock("../../src/services/aiProvider.js", () => require("../helpers/fakeProvider.js").mockAiProviderModule());
jest.mock("../../src/services/aiUsage.js", () => ({ logAIUsage: jest.fn() }));

import { collectEdits, joinPieces, readEdits, splitPieces } from "../../src/services/aiDrafts/skills/document/pieces.js";
import { executeDocumentDraftSkill, executeDocumentReviewSkill } from "../../src/services/aiSkills.js";
import { readDesign } from "../../src/services/docDesign/index.js";
import { fakeProvider } from "../helpers/fakeProvider.js";
import { academy } from "../fixtures/approvalForm.js";
import { DESIGNED } from "../fixtures/designedDocument.js";

const filler = (n) => `${n}번째 단락입니다. ${"학생들은 모둠에서 맡은 일을 하고 서로 돕습니다. ".repeat(8)}`;
const chapter = (n) => `## ${n}장 준비\n${filler(n)}\n\n- 준비물 ${n}\n- 담당 ${n}\n\n\n| 차시 | 활동 |\n| --- | --- |\n| ${n} | 관찰 |`;
/** 만 자를 훌쩍 넘고, 마지막 장에만 연락처와 마침 날짜가 있다 */
const LONG = `\n${Array.from({ length: 60 }, (_, i) => chapter(i + 1)).join("\n\n")}\n\n문의: 010-1234-5678\n마침 날짜는 12월 20일입니다.\n`;

const answer = (edits, title = "캠프 계획") => fakeProvider.reply(`<<<TITLE>>>\n${title}\n<<<EDITS>>>\n${edits}\n<<<END>>>`);
const run = (message, currentContent = LONG, context = {}) =>
  executeDocumentDraftSkill({
    academyId: "test", user: { _id: "u1" }, academy: academy(), season: null, school: null, message,
    context: { writeMode: "refine", currentTitle: "캠프 계획", currentContent, docLook: "auto", ...context },
  });
const idIn = (source, said, design = null) => splitPieces(source, design).pieces.find(({ text }) => text.includes(said)).id;

beforeEach(() => fakeProvider.reset());

describe("조각", () => {
  test.each([["긴 문서", LONG], ["빈 줄로 시작하는 글", "\n\n첫 줄\n둘째 줄\n\n\n- 가\n- 나\n끝  \n\n"], ["윈도 줄바꿈", "가\r\n\r\n나"]])("고치지 않으면 원문 그대로다: %s", (_, source) => {
    expect(joinPieces(splitPieces(source, null), new Map())).toBe(source.replace(/\r\n/g, "\n"));
  });

  test("긴 표는 줄 사이에서 나뉘고, 한 줄을 고쳐도 나머지 줄은 그대로다", () => {
    const table = `| 주 | 내용 |\n| --- | --- |\n${Array.from({ length: 80 }, (_, i) => `| ${i + 1} | ${i + 1}주차에 할 일을 적습니다 |`).join("\n")}`;
    const whole = splitPieces(table, null);
    expect(whole.pieces.length).toBeGreaterThan(1);
    const last = whole.pieces.at(-1);
    const out = joinPieces(whole, new Map([[last.id, { text: last.text.replace("80주차에 할 일을 적습니다", "발표회") }]]));
    expect(out).toBe(table.replace("80주차에 할 일을 적습니다", "발표회"));
  });

  test("더하기, 빼기, 맨 앞에 넣기", () => {
    const whole = splitPieces("# 제목\n첫 문단\n\n- 가\n\n끝", null);
    const ids = new Set(whole.pieces.map(({ id }) => id));
    const edit = (written) => joinPieces(whole, collectEdits(readEdits(written, ids), whole.pieces));
    expect(edit("[[2-]]\n[[3+]]\n- 나\n[[4+]]\n덧붙임")).toBe("# 제목\n\n- 가\n- 나\n\n끝\n\n덧붙임");
    expect(edit("[[0+]]\n알림")).toBe("알림\n\n# 제목\n첫 문단\n\n- 가\n\n끝");
    expect(edit("[[1-]]")).toBe("첫 문단\n\n- 가\n\n끝");
    expect(edit("[[9]]\n없는 번호\n[[2]]\n")).toBe("# 제목\n첫 문단\n\n- 가\n\n끝"); // 번호만 적은 것은 빼라는 말이 아니다
  });
});

describe("긴 문서 다듬기", () => {
  test("끝까지 보이고, 마지막 줄만 고치면 나머지는 글자 그대로 남는다", async () => {
    answer(`[[${idIn(LONG, "마침 날짜")}]]\n문의: 010-1234-5678\n마침 날짜는 12월 22일입니다.`);
    const { draft, text } = await run("마침 날짜를 12월 22일로 바꿔 줘");
    expect(LONG.length).toBeGreaterThan(14000);
    expect(fakeProvider.userText()).toContain("마침 날짜는 12월 20일입니다.");
    expect(fakeProvider.userText()).not.toContain("<<<CONTENT>>>");
    expect(fakeProvider.calls[0].systemInstruction).toContain("<<<EDITS>>>");
    expect(draft.content).toBe(LONG.replace("12월 20일", "12월 22일"));
    expect(text).toBe("「캠프 계획」 문서를 다듬었습니다.");
    expect(fakeProvider.calls).toHaveLength(1);
  });

  test("거의 다 바뀌는 요청이면 문서를 나눠 모두 고친다", async () => {
    answer("[[ALL]]");
    const total = splitPieces(LONG, null).pieces.length;
    for (let i = 0; i < 20; i += 1) answer("");
    await run("전체를 부드러운 말투로 바꿔 줘").catch(() => {});
    const parts = fakeProvider.calls.slice(1);
    const seen = parts.flatMap((_, i) => [...fakeProvider.userText(i + 1).split("## 이번에 고칠 부분")[1].matchAll(/^\[\[(\d+)\]\]$/gm)].map((m) => Number(m[1])));
    expect(seen).toEqual(Array.from({ length: total }, (_, i) => i + 1));
    expect(parts.length).toBeGreaterThan(2);
    expect(fakeProvider.userText(1)).toContain("전체를 부드러운 말투로 바꿔 줘");
  });

  test("나눠 고친 글을 제자리에 잇고, 답이 끊긴 부분은 반으로 나눠 다시 받는다", async () => {
    const [one, two] = [idIn(LONG, "준비물 1\n"), idIn(LONG, "준비물 24")];
    answer("[[ALL]]");
    fakeProvider.reply(`<<<TITLE>>>\nt\n<<<EDITS>>>\n[[${one}]]\n${"끊긴 글 ".repeat(2000)}`);
    for (let i = 0; i < 20; i += 1) answer(`[[${one}]]\n- 준비물 하나\n[[${two}]]\n- 준비물 스물넷`);
    const { draft } = await run("항목을 한글 수로 바꿔 줘");
    expect(draft.content).toContain("- 준비물 하나");
    expect(draft.content).toContain("- 준비물 스물넷");
    expect(draft.content).not.toContain("끊긴 글");
    expect(draft.content).toContain(filler(13));
  });

  test("바뀌는 곳이 없으면 한 번 다시 묻고, 그래도 없으면 다듬었다고 하지 않는다", async () => {
    answer("");
    answer("");
    await expect(run("틀린 곳이 있으면 고쳐 줘")).rejects.toMatchObject({ status: 400, message: expect.stringContaining("바꿀 곳을 찾지 못했습니다") });
    expect(fakeProvider.calls).toHaveLength(2);
  });

  test("한 번에 읽는 양보다 길면 어디까지 읽었는지 말하고 뒤는 그대로 둔다", async () => {
    const huge = Array.from({ length: 8 }, () => LONG.trim()).join("\n\n");
    expect(huge.length).toBeGreaterThan(100000);
    answer(`[[1]]\n## 첫 장`);
    const { draft, text } = await run("첫 제목을 「첫 장」으로 바꿔 줘", huge);
    expect(text).toContain("앞 100,000자까지 읽었습니다");
    expect(draft.content).toBe(huge.replace("## 1장 준비", "## 첫 장"));
  });

  test("새로 넣은 연락처는 가리고, 문서와 요청에 있던 것은 둔다", async () => {
    answer(`[[${idIn(LONG, "마침 날짜")}]]\n문의: 010-1234-5678, 010-9999-8888`);
    const { draft } = await run("문의 줄을 다듬어 줘");
    expect(draft.content).toContain("010-1234-5678");
    expect(draft.content).not.toContain("010-9999-8888");
  });
});

test("디자인이 있는 긴 문서는 고친 곳에도 디자인이 남고, 다른 곳은 원문 그대로다", async () => {
  const styled = Array.from({ length: 60 }, () => DESIGNED).join("\n\n");
  const design = readDesign(styled);
  expect(design.outline.length).toBeGreaterThan(10000);
  const target = splitPieces(styled, design).pieces.at(-1);
  answer(`[[${target.id}]]\n${target.text}\n- 새로 넣은 줄`);
  const { draft } = await run("맨 끝에 한 줄 더해 줘", styled);
  expect(draft.content).toContain("새로 넣은 줄");
  expect(draft.content).not.toMatch(/\[\[|style=/);
  expect(draft.dressed).toContain("새로 넣은 줄");
  expect(draft.dressed.startsWith(DESIGNED.trim().slice(0, 200))).toBe(true);
});

test("점검은 4만 자가 넘는 문서도 끝까지 읽는다", async () => {
  const text = Array.from({ length: 3 }, () => LONG.trim()).join("\n\n");
  expect(text.length).toBeGreaterThan(40000);
  fakeProvider.reply(JSON.stringify({ summary: "좋습니다.", overallLevel: "good", items: [{ field: "본문", level: "good", comment: "적절합니다." }] }));
  const review = (documentText) => executeDocumentReviewSkill({ academyId: "test", user: { _id: "u1" }, academy: academy(), season: null, school: null, context: { documentTitle: "계획", documentText }, message: "" });
  const out = await review(`${text}\n\n맨 끝 문장`);
  expect(fakeProvider.userText()).toContain("맨 끝 문장");
  expect(out.text).not.toContain("까지 읽었습니다");
});
