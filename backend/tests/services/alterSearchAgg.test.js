import { syllabusTimeText } from "../../src/services/alterSearchTables.js";
import {
  formatAggregateNote,
  formatAggNumber,
  formatFallbackTotals,
  parseNumericCell,
  splitTotalRows,
  summarizeNumericColumns,
} from "../../src/services/alterSearchAgg.js";
import {
  buildSqlPrompt,
  buildSummaryPrompt,
} from "../../src/services/alterSearch.js";

describe("alterSearchAgg", () => {
  test("parseNumericCell accepts numbers, text digits, and hour suffixes", () => {
    expect(parseNumericCell(7)).toBe(7);
    expect(parseNumericCell("16")).toBe(16);
    expect(parseNumericCell("7시간")).toBe(7);
    expect(parseNumericCell("3.5시간")).toBe(3.5);
    expect(parseNumericCell("1,200")).toBe(1200);
    expect(parseNumericCell("")).toBeNull();
    expect(parseNumericCell("2026학년도")).toBeNull();
    expect(parseNumericCell("2024-03-01")).toBeNull();
    expect(parseNumericCell(true)).toBeNull();
  });

  test("formatAggNumber avoids float noise and negative zero", () => {
    expect(formatAggNumber(70)).toBe("70");
    expect(formatAggNumber(0.1 + 0.2)).toBe("0.3");
    expect(formatAggNumber(-0)).toBe("0");
  });

  test("summarizeNumericColumns sums 시간 from text cells (69 vs 70 case)", () => {
    const hours = [2, 7, 3, 16, 7, 4, 9, 3, 8, 6, 5];
    expect(hours.reduce((a, b) => a + b, 0)).toBe(70);
    const rows = hours.map((n, i) => ({
      학년: i < 5 ? "10학년" : "11학년",
      "일자 또는 기간": `2024-0${(i % 9) + 1}-01`,
      시간: String(n),
    }));
    const stats = summarizeNumericColumns(
      ["학년", "일자 또는 기간", "시간"],
      rows
    );
    expect(stats).toHaveLength(1);
    expect(stats[0].column).toBe("시간");
    expect(stats[0].count).toBe(11);
    expect(stats[0].sum).toBe(70);
    expect(formatAggregateNote(stats, { rowCount: 11 })).toMatch(/합=70/);
    expect(formatFallbackTotals(stats)).toMatch(/시간 합계 70/);
  });

  test("skips id, date, grade, and year-like columns", () => {
    const rows = [
      {
        user_id: "100001",
        학년: "10학년",
        year: "2026",
        점수: "4",
      },
      {
        user_id: "100002",
        학년: "11학년",
        year: "2025",
        점수: "6",
      },
    ];
    const stats = summarizeNumericColumns(
      ["user_id", "학년", "year", "점수"],
      rows
    );
    expect(stats.map((s) => s.column)).toEqual(["점수"]);
    expect(stats[0].sum).toBe(10);
  });

  test("skips mixed text columns that are not numeric hints", () => {
    const rows = [
      { 활동내용: "도서관 정리", 횟수: "2" },
      { 활동내용: "캠페인", 횟수: "3" },
    ];
    const stats = summarizeNumericColumns(["활동내용", "횟수"], rows);
    expect(stats.map((s) => s.column)).toEqual(["횟수"]);
    expect(stats[0].sum).toBe(5);
  });

  test("buildSummaryPrompt includes server aggregates and forbids re-adding", () => {
    const note = formatAggregateNote(
      summarizeNumericColumns(
        ["시간"],
        [{ 시간: "2" }, { 시간: "7" }, { 시간: "61" }]
      ),
      { rowCount: 3 }
    );
    const prompt = buildSummaryPrompt({
      message: "권시은 봉사 총 시간",
      sql: 'SELECT "시간" FROM archive',
      columns: ["시간"],
      rows: [{ 시간: "2" }, { 시간: "7" }, { 시간: "61" }],
      rowCount: 3,
      truncated: false,
      wantViz: false,
      aggregateNote: note,
    });
    expect(prompt).toMatch(/확정 계산/);
    expect(prompt).toMatch(/합=70/);
    expect(prompt).toMatch(/표본을 다시 더하거나 어림하지 마세요/);
    expect(prompt).toMatch(/코드 펜스는 넣지 마세요/);
  });

  test("buildSqlPrompt tells the model to CAST text hours and leave list sums to the server", () => {
    const prompt = buildSqlPrompt({
      ddl: "CREATE TABLE archive (\"시간\" TEXT);",
      message: "권시은 봉사 총 시간",
      seasonNote: "범위: 활성 학기 전부",
    });
    expect(prompt).toMatch(/SUM\(CAST\("시간" AS REAL\)\)/);
    expect(prompt).toMatch(/합·평균은 서버가 계산합니다/);
  });

  test("formatAggregateNote mentions truncation and empty stats stay blank", () => {
    expect(formatAggregateNote([])).toBe("");
    expect(formatFallbackTotals([])).toBe("");
    const note = formatAggregateNote(
      [{ column: "시간", count: 2, skipped: 0, sum: 9, avg: 4.5, min: 2, max: 7 }],
      { rowCount: 2, truncated: true }
    );
    expect(note).toMatch(/저장된 행만/);
    expect(note).toMatch(/합=9/);
  });

  describe("splitTotalRows (#1402)", () => {
    const columns = ["학년", "반", "인원"];
    test("ROLLUP-style total row with a blank class is taken out of the sum", () => {
      const rows = [
        { 학년: 2, 반: "1반", 인원: 16 },
        { 학년: 2, 반: "2반", 인원: 10 },
        { 학년: 2, 반: null, 인원: 26 },
      ];
      const { rows: parts, totals } = splitTotalRows(columns, rows);
      expect(parts).toHaveLength(2);
      expect(totals).toEqual([rows[2]]);
      expect(summarizeNumericColumns(columns, parts)[0].sum).toBe(26);
    });
    test("a row labelled 전체 or total is a total row too", () => {
      const rows = [
        { 반: "전체", 인원: 26 },
        { 반: "1반", 인원: 16 },
        { 반: "2반", 인원: 10 },
      ];
      expect(splitTotalRows(["반", "인원"], rows).totals).toEqual([rows[0]]);
      const english = [{ class: "A", n: 3 }, { class: "B", n: 4 }, { class: "Grand Total", n: 7 }];
      expect(splitTotalRows(["class", "n"], english).totals).toHaveLength(1);
    });
    test("an ordinary row that happens to equal the others' sum stays", () => {
      const rows = [
        { 반: "1반", 인원: 16 },
        { 반: "2반", 인원: 10 },
        { 반: "3반", 인원: 26 },
      ];
      expect(splitTotalRows(["반", "인원"], rows).totals).toEqual([]);
    });
    test("a blank label whose number is not the sum stays (학년 미기재 group)", () => {
      const rows = [
        { 반: "1반", 인원: 16 },
        { 반: "2반", 인원: 10 },
        { 반: "", 인원: 3 },
      ];
      expect(splitTotalRows(["반", "인원"], rows).totals).toEqual([]);
    });
    test("two rows are never split", () => {
      const rows = [{ 반: "1반", 인원: 16 }, { 반: null, 인원: 16 }];
      expect(splitTotalRows(["반", "인원"], rows).rows).toHaveLength(2);
    });
    test("the note tells the model the total row was not counted", () => {
      const note = formatAggregateNote(summarizeNumericColumns(columns, [{ 인원: 16 }, { 인원: 10 }]), { rowCount: 2, totalRows: 1 });
      expect(note).toContain("합=26");
      expect(note).toContain("합계 행 1개");
    });
  });
});

describe("한 대상의 인원이 행마다 되풀이된 표(#2646)", () => {
  const rows = [
    ...Array.from({ length: 17 }, (_, i) => ({ syllabus_id: "s1", student_name: `학생${i}`, point: 3, student_count: 17 })),
    ...Array.from({ length: 16 }, (_, i) => ({ syllabus_id: "s2", student_name: `학생${i}`, point: 2, student_count: 16 })),
  ];
  const cols = ["syllabus_id", "student_name", "point", "student_count"];
  test("인원 칸은 수업마다 한 번만 더하고, 학점은 행마다 더한다", () => {
    const stats = summarizeNumericColumns(cols, rows);
    expect(stats.find((s) => s.column === "student_count")).toMatchObject({ sum: 33, count: 2, repeatedBy: "syllabus_id", rowSum: 17 * 17 + 16 * 16 });
    expect(stats.find((s) => s.column === "point")).toMatchObject({ sum: 83, count: 33 });
    expect(formatAggregateNote(stats)).toContain('"student_count": 합=33 (같은 syllabus_id마다 되풀이된 값이라');
  });
  test("수업마다 한 줄이면 그대로 더한다", () => {
    const stats = summarizeNumericColumns(["syllabus_id", "student_count"], [{ syllabus_id: "s1", student_count: 17 }, { syllabus_id: "s2", student_count: 16 }]);
    expect(stats[0]).toMatchObject({ sum: 33, count: 2 });
    expect(stats[0].repeatedBy).toBeUndefined();
  });
});

test("수업 시간 칸 글(#2642)", () => {
  expect(syllabusTimeText([{ label: "화2", day: "화", start: "09:50", end: "10:35" }, { label: "목4", day: "목", start: "11:25", end: "12:10" }])).toBe("화2 09:50~10:35, 목4 11:25~12:10");
  expect(syllabusTimeText(undefined)).toBe("");
});
