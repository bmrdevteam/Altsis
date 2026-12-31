import fs from "fs";
import path from "path";
import {
  applyFormDraftToBlocks,
  TFormDraftApplyInput,
} from "./formDraftApply";
import { EditorBlock } from "editor/types";

const tableBlock = (): EditorBlock => ({
  id: "b-table",
  type: "table",
  data: {
    columns: [1, 1],
    table: [
      [
        {
          id: "c-keep",
          type: "paragraph",
          data: { text: "유지" },
          backgroundColor: "#ffffff",
        },
        {
          id: "c-edit",
          type: "paragraph",
          data: { text: "월요일" },
        },
      ],
      [
        {
          id: "c-input",
          type: "input",
          name: "학습목표",
          data: { text: "" },
        },
        {
          id: "c-other",
          type: "paragraph",
          data: { text: "화요일" },
        },
      ],
    ],
  },
});

describe("applyFormDraftToBlocks", () => {
  test("create replaces blocks", () => {
    const next: TFormDraftApplyInput = {
      writeMode: "create",
      title: "새 시간표",
      blocks: [
        { id: "n1", type: "paragraph", data: { text: "안내" } },
      ],
    };
    const result = applyFormDraftToBlocks(
      { title: "이전", blocks: [tableBlock()] },
      next
    );
    expect(result.applied).toBe(true);
    expect(result.title).toBe("새 시간표");
    expect(result.blocks).toHaveLength(1);
    expect(result.blocks[0].id).toBe("n1");
  });

  test("refine updateCell keeps untouched cells and input ids", () => {
    const current = { title: "강의계획서", blocks: [tableBlock()] };
    const result = applyFormDraftToBlocks(current, {
      writeMode: "refine",
      title: "강의계획서",
      ops: [
        {
          op: "updateCell",
          blockId: "b-table",
          row: 0,
          col: 1,
          patch: { data: { text: "수요일" }, id: "should-not-apply-on-input" },
        },
        {
          op: "updateCell",
          blockId: "b-table",
          row: 1,
          col: 0,
          patch: { id: "hacked-id", placeholder: "목표를 적으세요" },
        },
      ],
    });
    expect(result.applied).toBe(true);
    const table = (result.blocks[0].data as { table: Array<Array<{ id: string; data?: { text?: string }; placeholder?: string }>> }).table;
    expect(table[0][0].data?.text).toBe("유지");
    expect(table[0][1].data?.text).toBe("수요일");
    expect(table[1][0].id).toBe("c-input");
    expect(table[1][0].placeholder).toBe("목표를 적으세요");
    expect(table[1][1].data?.text).toBe("화요일");
  });

  test("refine updateCell applies backgroundColor only to the target cell", () => {
    const current = { title: "강의계획서", blocks: [tableBlock()] };
    const result = applyFormDraftToBlocks(current, {
      writeMode: "refine",
      ops: [
        {
          op: "updateCell",
          blockId: "b-table",
          row: 0,
          col: 1,
          patch: { backgroundColor: "#eef2ff", fontWeight: 700 },
        },
      ],
    });
    expect(result.applied).toBe(true);
    const table = (
      result.blocks[0].data as {
        table: Array<
          Array<{ backgroundColor?: string; fontWeight?: number }>
        >;
      }
    ).table;
    expect(table[0][1].backgroundColor).toBe("#eef2ff");
    expect(table[0][1].fontWeight).toBe(700);
    expect(table[0][0].backgroundColor).toBe("#ffffff");
    expect(table[0][0].fontWeight).toBeUndefined();
    expect(table[1][1].backgroundColor).toBeUndefined();
  });

  test("drops ops for missing block or cell", () => {
    const current = { title: "시간표", blocks: [tableBlock()] };
    const result = applyFormDraftToBlocks(current, {
      writeMode: "refine",
      ops: [
        { op: "updateCell", blockId: "missing", row: 0, col: 0, patch: { data: { text: "x" } } },
        { op: "updateCell", blockId: "b-table", row: 9, col: 9, patch: { data: { text: "x" } } },
      ],
    });
    expect(result.applied).toBe(false);
    expect(
      (current.blocks[0].data as { table: Array<Array<{ data?: { text?: string } }>> }).table[0][0].data?.text
    ).toBe("유지");
  });
});

test("맨 위에 넣으라는 새 블록은 맨 앞에 들어간다", () => {
  const block = { id: "n1", type: "paragraph", data: { text: "안내" } } as EditorBlock;
  const out = applyFormDraftToBlocks(
    { title: "양식", blocks: [tableBlock()] },
    { kind: "form", writeMode: "refine", ops: [{ op: "addBlock", afterId: "top", block }] }
  );
  expect(out.blocks.map((one) => one.id)).toEqual(["n1", "b-table"]);
});

describe("스타일 입히기", () => {
  const look = { fontFamily: "Noto Serif KR", borderWidth: 1, borderColor: "#9dbab0", borderStyle: "solid", backgroundColor: "#eef4f1" };

  test("새 초안에 담긴 글꼴과 줄은 그대로 남는다", () => {
    const table = tableBlock();
    Object.assign((table.data as any).table[0][0], look);
    const blocks = [{ id: "t", type: "paragraph", data: { text: "제목", fontFamily: "Noto Serif KR", fontSize: "24px", textAlign: "center" } } as EditorBlock, table];
    expect(applyFormDraftToBlocks({ title: "", blocks: [] }, { writeMode: "create", blocks }).blocks).toEqual(blocks);
  });

  test("다듬기에서는 모양만 바꾸고 글은 바꾸지 않는다", () => {
    const before = tableBlock();
    const op = { op: "dressBlock", blockId: "b-table", data: { borderWidth: 2, table: [] }, cells: [{ style: { ...look, data: { text: "바뀐 글" }, type: "input" }, at: [[0, 0], [9, 9]] }] };
    const out = applyFormDraftToBlocks({ title: "양식", blocks: [before] }, { writeMode: "refine", ops: [op] });
    const [was, now] = [before, out.blocks[0]].map((block) => block.data as any);
    expect(out.applied).toBe(true);
    expect(now.borderWidth).toBe(2);
    expect(now.table[0][0]).toEqual({ ...was.table[0][0], ...look });
    expect(now.table[1]).toEqual(was.table[1]);
  });
});

/** 서버(backend/tests/services/formTableInsert.test.js)와 같은 경우를 본다. 서버도 앞 초안에 같은 고치기를 적용한다. */
describe("줄·칸 끼우기는 서버와 같다", () => {
  const cases = JSON.parse(
    fs.readFileSync(path.join(__dirname, "../../../backend/tests/services/__fixtures__/formTableInsert.cases.json"), "utf8")
  );
  const cellOf = (span: string, id: string) => {
    const [rowSpan, colSpan] = span.split("x").map(Number);
    return { id, type: "paragraph", data: { text: id }, ...(rowSpan > 1 && { rowSpan }), ...(colSpan > 1 && { colSpan }) };
  };
  const spanText = ({ rowSpan, colSpan }: any) => (rowSpan || colSpan ? `${rowSpan ?? 1}x${colSpan ?? 1}` : "");

  test.each(cases as any[])("$name", ({ op, columns, spans, repeat, expect: want }) => {
    const table = spans.map((row: string[], r: number) => row.map((span, c) => cellOf(span, `${r}-${c}`)));
    const blocks: any[] = [{ id: "t", type: "table", data: { columns, table, ...(repeat && { dataRepeat: repeat }) } }];
    const { data } = applyFormDraftToBlocks({ title: "양식", blocks }, { writeMode: "refine", ops: [{ ...op, blockId: "t" }] }).blocks[0] as any;
    expect({ columns: data.columns, spans: data.table.map((row: any[]) => row.map(spanText)), repeat: data.dataRepeat }).toEqual({
      repeat: undefined,
      ...want,
    });
  });
});
