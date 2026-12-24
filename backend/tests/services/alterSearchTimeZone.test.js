/**
 * 통합 검색 표의 시각 칸은 학교 시간대로 적는다(T7).
 * 「서울 학원은 글자까지 같다」는 tests/tz/checkSeoulGolden.mjs가 옛 식과 견준다 — 여기는 시간대를 저장한 학원을 본다.
 */
import { searchTimeColumns, searchTimeText } from "../../src/services/alterSearchSql.js";
import { mapOneFormSearchRow } from "../../src/services/alterSearchCatalog.js";
import { FORMS_TABLE } from "../../src/services/alterSearchTables.js";

const NY = "America/New_York";

describe("통합 검색 표의 시각 칸", () => {
  test("시간대를 주지 않으면 서울, 주면 그 학교 시각", () => {
    expect(searchTimeText("2026-12-18T19:45:00.000Z")).toBe("2026-12-19 04:45");
    expect(searchTimeText("2026-12-18T19:45:00.000Z", NY)).toBe("2026-12-18 14:45");
    // 서머타임이 시작되는 날: 02시가 없다
    expect(searchTimeText("2026-03-08T06:59:00.000Z", NY)).toBe("2026-03-08 01:59");
    expect(searchTimeText("2026-03-08T07:00:00.000Z", NY)).toBe("2026-03-08 03:00");
    expect(searchTimeText("", NY)).toBe("");
    expect(searchTimeText("틀린 글", NY)).toBe("틀린 글");
  });

  test("글자로 정렬하면 시간 순이다(같은 시간대 안에서)", () => {
    const instants = ["2026-12-31T23:30:00Z", "2026-01-01T04:59:00Z", "2026-06-15T12:00:00Z", "2026-11-01T05:30:00Z"];
    const byText = [...instants].sort((a, b) => searchTimeText(a, NY).localeCompare(searchTimeText(b, NY)));
    expect(byText).toEqual([...instants].sort((a, b) => Date.parse(a) - Date.parse(b)));
  });

  test("응답 표의 제출 시각도 같은 시간대를 쓴다", () => {
    const row = { _id: "r1", _submittedAt: new Date("2026-12-18T19:45:00.000Z"), data: {} };
    expect(mapOneFormSearchRow({ _id: "f1", title: "신청" }, row, []).submitted_at).toBe("2026-12-19 04:45");
    expect(mapOneFormSearchRow({ _id: "f1", title: "신청" }, row, [], NY).submitted_at).toBe("2026-12-18 14:45");
  });

  test("칸 설명의 「(한국)」은 다른 시간대 학원에서만 바뀐다", () => {
    expect(searchTimeColumns(FORMS_TABLE.columns)).toBe(FORMS_TABLE.columns);
    const created = searchTimeColumns(FORMS_TABLE.columns, NY).find((col) => col.name === "created_at");
    expect(created.comment).toBe(`만든 시각(학교 시간 ${NY})`);
    expect(FORMS_TABLE.columns.find((col) => col.name === "created_at").comment).toBe("만든 시각(한국)");
    expect(searchTimeColumns(FORMS_TABLE.columns, NY).filter((col, i) => col !== FORMS_TABLE.columns[i])).toHaveLength(1);
  });
});
