import { formRepairRequest, unlabeledFormCells } from "../../src/services/formDraft.js";

const p = (text) => ({ type: "paragraph", data: { text } });
const input = (extra = {}) => ({ type: "input", data: { text: "" }, ...extra });
const check = () => ({ type: "checkbox", data: { text: "" } });

describe("양식 초안의 이름 없는 입력 칸(2026-12-11 실측: 주간 학습 계획서 '작성 정보' 줄)", () => {
  test("왼쪽 이름 칸·위 머리 칸·placeholder가 없는 칸만 찾는다", () => {
    const draft = {
      writeMode: "create",
      blocks: [
        { id: "b1", type: "table", data: { table: [[p("작성 정보"), input(), input(), input()]] } },
        {
          id: "b2",
          type: "table",
          data: { table: [[p("이름"), input(), p("주차"), input(), input({ placeholder: "날짜" })]] },
        },
        {
          id: "b3",
          type: "table",
          data: { table: [[p(""), p("월"), p("화")], [p("1교시"), check(), check()], [p("2교시"), check(), check()]] },
        },
      ],
    };
    expect(unlabeledFormCells(draft)).toEqual([
      { blockId: "b1", row: 1, col: 3, rowLabel: "작성 정보" },
      { blockId: "b1", row: 1, col: 4, rowLabel: "작성 정보" },
    ]);
    expect(formRepairRequest(draft)).toMatch(/b1 1행 3열/);
  });

  test("다듬기 결과와 문제없는 양식은 고쳐 쓰지 않는다", () => {
    expect(unlabeledFormCells({ writeMode: "refine", ops: [] })).toEqual([]);
    expect(formRepairRequest({ writeMode: "create", blocks: [{ id: "b", type: "paragraph", data: { text: "안내" } }] })).toBe("");
  });
});
