import { figureValues } from "../../src/services/aiDrafts/skills/sheet/calc.js";
import { readSheetPages } from "../../src/services/aiDrafts/skills/sheet/pages.js";

/** 채점표: 첫 학생은 제때, 둘째는 이틀 늦게 냄, 셋째 줄은 아직 비어 있음 */
const sheet = (total, rows = [["가상1", 5, 9, null], ["가상2", 4, 10, 2], [null, null, null, null]]) => {
  const { ops, problems } = readSheetPages(
    {
      title: "채점표",
      pages: [{
        name: "채점표", title: "채점표",
        figures: [{ label: "모두", value: "=SUM([최종])" }, { label: "적힌 줄", value: "=COUNT([최종])" }],
        columns: [
          { label: "학생" }, { label: "주제", kind: "number" }, { label: "분석", kind: "number" }, { label: "늦은 날", kind: "number" },
          { label: "요소합", kind: "number", formula: "=[@주제]+[@분석]" }, { label: "감점", kind: "number", formula: "=MIN([@늦은 날],3)*2" },
          { label: "최종", kind: "number", formula: total },
        ],
        rows,
      }],
    },
    { place: "here", names: [] }
  );
  expect(problems).toEqual([]);
  return { page: ops[1].page, values: figureValues([ops[1].page]) };
};

describe("늦은 날을 비워 둔 줄의 합계(ch-22d)", () => {
  test.each([
    ["빼기", "=[@요소합]-[@감점]"],
    ["하한이 있는 빼기", "=MAX(0,[@요소합]-[@감점])"],
    ["갈라서 빼기", "=IF([@늦은 날]>3,0,MAX(0,[@요소합]-[@감점]))"],
    ["요소를 바로 더함", "=[@주제]+[@분석]-[@감점]"],
  ])("%s", (_, total) => {
    // 14 + (14 - 4) = 24, 빈 줄은 세지 않는다
    const { values } = sheet(total);
    expect(values).toEqual(["모두 24", "적힌 줄 2"]);
    expect(sheet(total).page.rows[2][6]).toMatch(/^=IF\(COUNT\(/);
  });

  test("비워 둘 일이 없는 칸은 그대로 둔다", () => {
    expect(sheet("=[@요소합]-[@감점]").page.rows[0][4]).not.toContain("SUM(");
  });
});

test("범위만 적은 합계 칸은 더한 값으로 센다(2026-12-29 ch-22d)", () => {
  expect(sheet("=[@주제]:[@분석]").values).toEqual(["모두 28", "적힌 줄 2"]);
});
