/** 양식 스타일: 글씨가 읽히고, 양식이 가질 수 있는 모양만 바꾸고, 글과 자료는 그대로 둔다. */
jest.mock("../../src/services/aiProvider.js", () => require("../helpers/fakeProvider.js").mockAiProviderModule());
jest.mock("../../src/services/aiUsage.js", () => ({ logAIUsage: jest.fn() }));

import { readFileSync } from "node:fs";
import path from "node:path";
import { formExemplarNote } from "../../src/alter/core/formExemplars.js";
import { DOC_LOOKS } from "../../src/services/aiDrafts/kernel/index.js";
import { executeFormDraftSkill } from "../../src/services/aiSkills.js";
import { normalizeFormDraft } from "../../src/services/formDraft.js";
import { applyFormOps } from "../../src/services/formDraftApply.js";
import { assignCellStyle, assignTableStyle, assignTextStyle, DRESS_KEYS, FORM_FONTS } from "../../src/services/formDraftCells.js";
import { FORM_LOOKS, formDressOps, wornFormLook } from "../../src/services/formDress.js";
import { fakeProvider } from "../helpers/fakeProvider.js";
import { academy } from "../fixtures/approvalForm.js";

const LOOKS = Object.keys(FORM_LOOKS);
const gradesDraft = () => normalizeFormDraft(JSON.parse(/<견본>\n([\s\S]*)\n<\/견본>/.exec(formExemplarNote("grades"))[1]), { formType: "print", writeMode: "create" });
const dress = (blocks, look, isNew) => applyFormOps({ title: "", blocks }, { ops: formDressOps(blocks, look, isNew) }).blocks;
const cellsOf = (blocks) => blocks.flatMap(({ data }) => (data.table || []).flat());
const bare = (value) => JSON.parse(JSON.stringify(value, (key, one) => (DRESS_KEYS.includes(key) ? undefined : one)));
const light = (hex) => {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

test("스타일의 id는 문서·시트의 여섯 가지와 같고, 글꼴 목록은 편집기의 두 패널과 같다", () => {
  expect(LOOKS).toEqual(DOC_LOOKS.map(({ id }) => id));
  for (const panel of ["ParagraphPanel", "TableCellPanel"]) {
    const source = readFileSync(path.resolve(process.cwd(), `../frontend/src/editor/layout/sidebar/panels/${panel}.tsx`), "utf8");
    const list = /const FONT_OPTIONS = \[([\s\S]*?)\n\];/.exec(source)[1];
    expect([...list.matchAll(/value: "([^"]+)"/g)].map(([, name]) => name)).toEqual([...FORM_FONTS]);
  }
});

describe.each(LOOKS)("%s", (look) => {
  const before = gradesDraft().blocks;
  const after = dress(before, look);

  test("검은 글씨가 어느 바탕에서나 또렷하다", () => {
    const backs = new Set(cellsOf(after).map(({ backgroundColor }) => backgroundColor).filter(Boolean));
    expect(backs.size).toBeGreaterThan(0);
    for (const back of backs) expect((light(back) + 0.05) / 0.05).toBeGreaterThan(12);
  });

  test("모양만 바뀌고 글과 자료 칸은 그대로이며, 넣은 모양은 정규화를 그대로 지난다", () => {
    expect(bare(after)).toEqual(bare(before));
    expect(after).not.toEqual(before);
    expect(normalizeFormDraft({ title: "x", blocks: after }, { formType: "print", writeMode: "create" }).blocks).toEqual(after);
    for (const op of formDressOps(before, look)) for (const style of [op.data, ...(op.cells || []).map((one) => one.style)]) for (const key of Object.keys(style)) expect(DRESS_KEYS).toContain(key);
  });

  test("머리와 줄 이름과 값 칸이 갈리고, 줄 없는 칸에는 줄이 생기지 않는다", () => {
    const info = after[1].data.table[0];
    const [head, body] = after[3].data.table;
    expect(head[0].backgroundColor).toBe(FORM_LOOKS[look].head[0]);
    expect(info[0].fontWeight).toBeGreaterThanOrEqual(600);
    expect(body[0].backgroundColor).toBeUndefined();
    expect(body[0].borderColor).toBe(FORM_LOOKS[look].body.borderColor);
    expect(after.at(-1).data.table.flat().every((cell) => cell.borderStyle === "none" && !cell.borderColor)).toBe(true);
    expect(after.at(-1).data.borderWidth).toBeUndefined();
  });

  test("입은 스타일을 알아보고, 다른 스타일로 갈아입혀도 처음부터 입힌 것과 같은 바탕이 된다", () => {
    expect(wornFormLook(after)).toBe(look);
    const other = LOOKS[(LOOKS.indexOf(look) + 1) % LOOKS.length];
    const backs = (blocks) => cellsOf(blocks).map(({ backgroundColor, borderColor, fontWeight }) => [backgroundColor, borderColor, fontWeight]);
    expect(backs(dress(after, other))).toEqual(backs(dress(before, other)));
  });
});

test("머리를 표시하지 않은 표는 자리로 짐작한다", () => {
  const text = (id, value) => ({ id, type: "paragraph", data: { text: value } });
  const grid = [{ id: "t", type: "table", data: { columns: [1, 1], table: [[text("a", "항목"), text("b", "값")], [text("c", "이름"), { id: "d", type: "input", data: { text: "" } }]] } }];
  const [[a, b], [, d]] = dress(grid, "indigo")[0].data.table;
  expect([a, b].map((cell) => cell.backgroundColor)).toEqual(["#cfe0f5", "#cfe0f5"]);
  expect(d.backgroundColor).toBeUndefined();
  const facts = [{ id: "t", type: "table", data: { columns: [1, 1], table: [[text("a", "이름"), { id: "d", type: "data", data: { text: "" } }]] } }];
  expect(dress(facts, "indigo")[0].data.table[0][0].backgroundColor).toBe("#edf2f9");
});

test("모르는 글꼴과 위험한 값은 받지 않는다", () => {
  for (const fontFamily of ["Comic Sans", "Pretendard;color:red", "url(x)", "'Pretendard', serif", ["Pretendard"], {}, null]) {
    expect(assignCellStyle({}, { fontFamily })).toEqual({});
    expect(assignTextStyle({}, { fontFamily })).toEqual({});
  }
  expect(assignCellStyle({}, { fontFamily: "Noto Serif KR" })).toEqual({ fontFamily: "Noto Serif KR" });
  expect(assignTextStyle({ text: "글" }, { fontSize: "24px", fontWeight: 700, textAlign: "center", backgroundColor: "#ffffff", position: "fixed" })).toEqual({ text: "글", fontSize: "24px", fontWeight: 700, textAlign: "center" });
  expect(assignTableStyle({}, { borderWidth: 6, borderStyle: "double", borderColor: "url(x)" })).toEqual({ borderWidth: 6, borderStyle: "double" });
  for (const raw of [null, {}, { borderWidth: 99, borderStyle: "double" }, { borderWidth: 2, borderStyle: "groove" }]) expect(assignTableStyle({}, raw)).toEqual({});
  const sneaky = { op: "dressBlock", blockId: "p", data: { text: "바뀐 글", fontWeight: 700 }, cells: [{ style: { data: { text: "x" } }, at: [[9, 9]] }] };
  expect(applyFormOps({ title: "", blocks: [{ id: "p", type: "paragraph", data: { text: "글" } }] }, { ops: [sneaky] }).blocks[0].data).toEqual({ text: "글", fontWeight: 700 });
});

describe("스킬에서", () => {
  const wrap = (body) => `<<<JSON>>>\n${JSON.stringify(body)}\n<<<END>>>`;
  const run = (context, reply) => {
    fakeProvider.reset();
    fakeProvider.reply(wrap(reply)).reply(wrap(reply));
    return executeFormDraftSkill({ academyId: "test", user: { _id: "u1", userId: "admin01", auth: "admin" }, academy: academy(), season: null, school: null, context: { formType: "print", ...context }, message: "양식 만들어 줘" });
  };
  const reply = { title: "성적표", blocks: gradesDraft().blocks };

  test("고르지 않으면 전과 같고, 고르면 입혀서 돌려준다", async () => {
    const plain = await run({}, reply);
    for (const formLook of ["auto", "plain", "nope"]) expect(await run({ formLook }, reply)).toEqual(plain);
    const out = await run({ formLook: "ink" }, reply);
    expect(out.draft.blocks).toEqual(dress(plain.draft.blocks, "ink"));
    expect(out.text).toContain("「먹」 스타일을 입혔습니다.");
  });

  const row = { op: "addRow", blockId: "b2", cells: ["## 생년월일", "", "", "", "", ""] };
  const added = { op: "addBlock", block: { id: "n1", type: "table", data: { columns: [1, 1], table: [["# 항목", "# 값"], ["## 이름", ""]] } } };
  const refine = { writeMode: "refine", ops: [row, added] };
  const styled = dress(gradesDraft().blocks, "apricot");

  test("다듬을 때는 새로 넣은 블록과 칸만 지금 양식의 스타일에 맞추고, 있던 것은 그대로다", async () => {
    const out = await run({ writeMode: "refine", formLook: "auto", currentBlocks: styled }, refine);
    const after = applyFormOps({ title: "", blocks: styled }, out.draft).blocks;
    after.slice(0, -1).forEach((block, i) => expect({ ...block, data: { ...block.data, ...(i === 1 && { table: [block.data.table[0]] }) } }).toEqual(styled[i]));
    expect(after[1].data.table[1][1].borderColor).toBe(FORM_LOOKS.apricot.body.borderColor);
    expect(after.at(-1).data.table[0][0].backgroundColor).toBe(FORM_LOOKS.apricot.head[0]);
    for (const context of [{}, { formLook: "plain" }]) expect((await run({ writeMode: "refine", currentBlocks: styled, ...context }, refine)).draft.ops.some(({ op }) => op === "dressBlock")).toBe(false);
    expect((await run({ writeMode: "refine", formLook: "auto", currentBlocks: gradesDraft().blocks }, refine)).draft.ops.some(({ op }) => op === "dressBlock")).toBe(false);
  });

  test("다듬을 때 스타일을 고르면 모두 갈아입히고, 고칠 글이 없어도 된다", async () => {
    const out = await run({ writeMode: "refine", formLook: "grid", currentBlocks: styled, currentTitle: "성적표" }, { writeMode: "refine", ops: [] });
    expect(wornFormLook(applyFormOps({ title: "", blocks: styled }, out.draft).blocks)).toBe("grid");
    expect(out.text).toBe("「성적표」 양식의 글은 그대로입니다. 「모눈」 스타일을 입혔습니다.");
    const whole = await run({ writeMode: "refine", formLook: "grid", currentBlocks: styled, currentTitle: "성적표", wholeDraftFromBase: true }, { writeMode: "refine", ops: [] });
    expect(wornFormLook(whole.draft.blocks)).toBe("grid");
  });
});
