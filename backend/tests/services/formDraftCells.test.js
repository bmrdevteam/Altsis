import { normalizeFormDraft, unlabeledFormCells } from "../../src/services/formDraft.js";
import { expandCell } from "../../src/services/formDraftCells.js";

describe("양식 초안의 칸 짧게 쓰기(2026-12-26 스킬 6차 sk-form-timetable: 시간표 하나에 28초)", () => {
  test("짧게 쓴 표가 길게 쓴 표와 같은 칸이 된다", () => {
    const draft = normalizeFormDraft(
      {
        title: "주간 시간표",
        blocks: [{ id: "b1", type: "table", data: { columns: [1, 1, 2], table: [["# 교시", "# 월", "# 비고"], ["## 1교시", "[check 월1]", "[input 특이 사항*]"], ["점심", "", { type: "time", data: { text: "12:10" } }]] } }],
      },
      { formType: "timetable", writeMode: "create" }
    );
    const [head, first, lunch] = draft.blocks[0].data.table;
    expect(head[1]).toMatchObject({ type: "paragraph", isHeader: true, fontWeight: 700, backgroundColor: "#eef2ff", align: "center", data: { text: "월" } });
    expect(first[0]).toMatchObject({ type: "paragraph", fontWeight: 600, backgroundColor: "#f8fafc", data: { text: "1교시" } });
    expect(first[1]).toMatchObject({ type: "checkbox", name: "월1", align: "center" });
    expect(first[2]).toMatchObject({ type: "input", name: "특이 사항", required: true });
    expect(lunch.map((cell) => [cell.type, cell.data.text])).toEqual([["paragraph", "점심"], ["paragraph", ""], ["time", "12:10"]]);
    const ids = draft.blocks[0].data.table.flat().map((cell) => cell.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(unlabeledFormCells(draft)).toEqual([]);
  });

  test("글과 섞어 쓴 체크·입력은 기호가 글자로 남지 않게 푼다", () => {
    expect(expandCell("[check 규칙 확인] 동아리 규칙을 확인했습니다.").data.text).toBe("☐ 동아리 규칙을 확인했습니다.");
    expect(expandCell("보호자: [input 보호자 이름*] (서명)").data.text).toBe("보호자: ________ (서명)");
  });

  test("객체와 숫자, 규칙에 없는 글은 뜻이 바뀌지 않는다", () => {
    const cell = { type: "select", name: "반", options: ["1", "2"] };
    expect(expandCell(cell)).toBe(cell);
    expect(expandCell(null)).toEqual({});
    expect(expandCell(3)).toEqual({ type: "paragraph", data: { text: "3" } });
    for (const text of ["#1 모둠", "[선택] 신청", "[check]"]) expect(expandCell(text)).toEqual({ type: "paragraph", data: { text } });
  });
});
