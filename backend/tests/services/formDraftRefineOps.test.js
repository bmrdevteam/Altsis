import { applyFormOps } from "../../src/services/formDraftApply.js";
import { describeFormRefine, normalizeFormDraftOps } from "../../src/services/formDraft.js";

const current = [
  {
    id: "t1",
    type: "table",
    data: {
      table: [
        [{ id: "a", type: "paragraph", data: { text: "개설배경" } }, { id: "b", type: "input", data: { text: "" } }],
        [{ id: "c", type: "paragraph", data: { text: "목표" } }, { id: "d", type: "input", data: { text: "" } }],
      ],
    },
  },
];
const ctx = { formType: "syllabus", currentBlocks: current, allowedLocations: new Set() };

describe("다듬기 ops의 새 행·열 (#741)", () => {
  test("addRow 뒤 새 행을 가리키는 updateCell이 버려지지 않는다", () => {
    const ops = normalizeFormDraftOps(
      [
        { op: "addRow", blockId: "t1", after: 1 },
        { op: "updateCell", blockId: "t1", row: 2, col: 0, patch: { text: "담당 교사 서명" } },
      ],
      ctx
    );
    expect(ops).toEqual([
      { op: "addRow", blockId: "t1", after: 1 },
      { op: "updateCell", blockId: "t1", row: 2, col: 0, patch: { data: { text: "담당 교사 서명" } } },
    ]);
    expect(describeFormRefine(ops, current)).toMatchObject({ text: "행 1개 추가", emptyAdds: 0 });
  });

  test("addRow의 cells는 새 행 칸을 채우고, 자리를 말하지 않으면 맨 끝에 붙는다", () => {
    const ops = normalizeFormDraftOps(
      [{ op: "addRow", blockId: "t1", cells: ["담당 교사 서명", { type: "input", name: "서명" }] }],
      ctx
    );
    expect(ops[0]).toEqual({ op: "addRow", blockId: "t1", after: 1 });
    expect(ops.slice(1).map((o) => [o.row, o.col])).toEqual([[2, 0], [2, 1]]);
  });

  test("빈 채로 남은 새 행은 요약에서 숨기지 않는다", () => {
    const ops = normalizeFormDraftOps(
      [
        { op: "updateCell", blockId: "t1", row: 0, col: 0, patch: { data: { text: "강의 개요" } } },
        { op: "addRow", blockId: "t1" },
      ],
      ctx
    );
    const refine = describeFormRefine(ops, current);
    expect(refine.text).toBe("칸 1곳 고침, 행 1개 추가");
    expect(refine.emptyAdds).toBe(1);
    expect(refine.emptyNote).toContain("새로 넣은 행 1개는 칸이 비어 있습니다");
  });

  test("표 밖의 칸은 여전히 버린다", () => {
    const ops = normalizeFormDraftOps(
      [{ op: "updateCell", blockId: "t1", row: 5, col: 0, patch: { text: "x" } }],
      ctx
    );
    expect(ops).toEqual([]);
  });
});

test("addBlock의 afterId \"top\"은 맨 위에, 없으면 맨 끝에 넣는다", () => {
  const block = { id: "n1", type: "paragraph", data: { text: "안내" } };
  const at = (op) => applyFormOps({ title: "양식", blocks: current }, { ops: normalizeFormDraftOps([op], ctx) }).blocks.map((one) => one.id);
  expect(at({ op: "addBlock", afterId: "top", block })).toEqual(["n1", "t1"]);
  expect(at({ op: "addBlock", block })).toEqual(["t1", "n1"]);
});
