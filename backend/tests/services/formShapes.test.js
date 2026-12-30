/** 관리자 양식의 형태: 견본이 스킬이 내는 꼴 그대로이고, 고른 때만 지시문에 실린다. */
jest.mock("../../src/services/aiProvider.js", () => require("../helpers/fakeProvider.js").mockAiProviderModule());
jest.mock("../../src/services/aiUsage.js", () => ({ logAIUsage: jest.fn() }));

import { formExemplarNote, formShapeType } from "../../src/alter/core/formExemplars.js";
import { DRAFT_SHAPES } from "../../src/alter/core/draftShapes.js";
import { executeFormDraftSkill } from "../../src/services/aiSkills.js";
import { FORM_DRAFT_MAX_BLOCKS, FORM_DRAFT_MAX_COLS, FORM_DRAFT_MAX_ROWS, formDraftProblems, normalizeFormDraft } from "../../src/services/formDraft.js";
import { expandCell } from "../../src/services/formDraftCells.js";
import { fakeProvider } from "../helpers/fakeProvider.js";
import { academy } from "../fixtures/approvalForm.js";

const SHAPES = DRAFT_SHAPES.form.map(({ id }) => id);
const exampleOf = (id) => JSON.parse(/<견본>\n([\s\S]*)\n<\/견본>/.exec(formExemplarNote(id))[1]);
const draftOf = (id) => normalizeFormDraft(exampleOf(id), { formType: formShapeType(id), writeMode: "create" });
const tables = (blocks) => blocks.filter(({ type }) => type === "table").map(({ data }) => data);

test("형태마다 맞는 양식 종류가 있고, 모르는 형태는 비어 있다", () => {
  expect(SHAPES.map((id) => [id, formShapeType(id)])).toEqual([
    ["timetable", "timetable"], ["syllabus", "syllabus"], ["grades", "print"], ["record", "print"], ["award", "print"], ["certificate", "print"],
  ]);
  for (const id of ["", undefined, "minutes", "constructor"]) {
    expect(formShapeType(id)).toBe("");
    expect(formExemplarNote(id)).toBe("");
  }
});

describe.each(SHAPES)("%s 견본", (id) => {
  const example = exampleOf(id);

  test("정규화해도 적은 것이 하나도 빠지지 않는다", () => {
    const draft = draftOf(id);
    expect(draft.title).toBe(example.title);
    expect(draft.blocks).toMatchObject(
      example.blocks.map((block) => (block.type === "table" ? { ...block, data: { ...block.data, table: block.data.table.map((row) => row.map(({ text, ...cell } = {}) => cell && {})) } } : block))
    );
    draft.blocks.forEach((block, b) => {
      if (block.type !== "table") return;
      block.data.table.forEach((row, r) => {
        row.forEach((cell, c) => {
          const { text, ...said } = expandCell(example.blocks[b].data.table[r][c]);
          expect(cell).toMatchObject(text === undefined ? said : { ...said, data: { text } });
        });
      });
    });
    expect(normalizeFormDraft(draft, { formType: formShapeType(id), writeMode: "create" })).toEqual(draft);
  });

  test("크기가 양식에 들어가고 줄마다 칸 수가 같다", () => {
    expect(example.blocks.length).toBeLessThanOrEqual(FORM_DRAFT_MAX_BLOCKS);
    for (const { columns, table } of tables(example.blocks)) {
      expect(columns.length).toBeLessThanOrEqual(FORM_DRAFT_MAX_COLS);
      expect(table.length).toBeLessThanOrEqual(FORM_DRAFT_MAX_ROWS);
      for (const row of table) expect(row).toHaveLength(columns.length);
    }
  });

  test("되풀이하는 줄은 표의 마지막 줄이고, 그 줄의 자료는 되풀이하는 곳에서 온다", () => {
    for (const { dataRepeat, table } of tables(example.blocks).filter((data) => data.dataRepeat)) {
      expect(dataRepeat.index).toBe(table.length - 1);
      const places = table[dataRepeat.index].flatMap((cell) => (cell.dataText || []).filter((piece) => piece.tag === "DATA").map((piece) => piece.location));
      expect(places.length).toBeGreaterThan(0);
      for (const place of places) expect(place.startsWith(`${dataRepeat.by}//`)).toBe(true);
    }
  });

  test("칸 이름이 겹치지 않고, 스킬의 점검에 걸리지 않는다", () => {
    const draft = draftOf(id);
    const names = tables(draft.blocks).flatMap(({ table }) => table.flat()).map(({ name }) => name).filter(Boolean);
    expect(new Set(names).size).toBe(names.length);
    expect(formDraftProblems(draft)).toEqual([]);
  });
});

test("시간표의 시각은 앞뒤가 이어지고 겹치지 않는다", () => {
  const [{ table }] = tables(draftOf("timetable").blocks);
  const times = table.slice(1).map(([first]) => [first.timeRangeStart, first.timeRangeEnd]);
  times.forEach(([start, end], i) => {
    expect(start < end).toBe(true);
    if (i) expect(times[i - 1][1] <= start).toBe(true);
  });
});

describe("지시문", () => {
  const ADMIN = { _id: "u1", userId: "admin01", auth: "admin" };
  const BLOCKS = [{ id: "b1", type: "table", data: { columns: [1, 1], table: [["# 항목", "# 값"], ["## 이름", "내용"]] } }];
  const wrap = (body) => `<<<JSON>>>\n${JSON.stringify(body)}\n<<<END>>>`;
  const run = async (context, message = "양식 만들어 줘") => {
    fakeProvider.reset();
    fakeProvider.reply(wrap(context.writeMode === "refine" ? { writeMode: "refine", ops: [{ op: "updateBlockData", blockId: "p1", patch: { text: "새 글" } }] } : { title: "양식", blocks: BLOCKS }));
    const out = await executeFormDraftSkill({ academyId: "test", user: ADMIN, academy: academy(), season: null, school: null, context, message });
    return { ...out, prompt: fakeProvider.userText(0) };
  };

  test("형태를 고르지 않으면 카드가 보낸 값이 있어도 지시문이 전과 한 글자도 다르지 않다", async () => {
    const before = await run({ formType: "print" });
    for (const formLook of ["auto", "plain", "ink", undefined]) expect((await run({ formType: "print", shape: "", formLook })).prompt).toBe(before.prompt);
    expect(before.prompt).not.toContain("<견본>");
    const refine = { writeMode: "refine", formType: "print", currentBlocks: [{ id: "p1", type: "paragraph", data: { text: "옛 글" } }] };
    expect((await run({ ...refine, shape: "grades", formLook: "auto" })).prompt).toBe((await run(refine)).prompt);
  });

  test("형태를 고르면 견본이 실리고, 열린 양식이 없으면 형태가 양식 종류를 정한다", async () => {
    const out = await run({ formType: "timetable", shape: "grades" });
    expect(out.prompt).toContain(formExemplarNote("grades"));
    expect(out.draft.formType).toBe("print");
    expect(out.text).not.toContain("형태를 쓰지 않았습니다");
  });

  test("열린 양식의 종류가 다르면 종류를 바꾸지 않고, 견본도 쓰지 않고, 답에서 알린다", async () => {
    const out = await run({ formType: "timetable", formId: "f1", shape: "grades" });
    expect(out.draft.formType).toBe("timetable");
    expect(out.prompt).not.toContain("<견본>");
    expect(out.text).toContain("「성적표」 형태를 쓰지 않았습니다. 이 형태는 출력 양식에서 만들 수 있습니다.");
  });
});
