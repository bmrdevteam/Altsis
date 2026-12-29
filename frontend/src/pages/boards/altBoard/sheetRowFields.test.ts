import {
  ALL_ROW_FIELDS,
  rowFieldsCover,
  rowFieldsQuery,
  wantedRowFields,
} from "./sheetRowFields";

const base = {
  viewMode: "table",
  visibleFieldIds: ["b", "a"],
  keyword: "",
  textFilters: {},
  dateFilters: {},
  sortFieldId: null,
};

describe("wantedRowFields", () => {
  test("표 보기는 보이는 칸만 (정렬된 id)", () => {
    expect(wantedRowFields(base)).toBe("a,b");
  });

  test("시간표·요약 보기는 전체", () => {
    expect(wantedRowFields({ ...base, viewMode: "timetable" })).toBe(ALL_ROW_FIELDS);
    expect(wantedRowFields({ ...base, viewMode: "summary" })).toBe(ALL_ROW_FIELDS);
  });

  test("문서 보기 목록은 필터·정렬 칸만 (본문은 한 건씩 따로)", () => {
    expect(wantedRowFields({ ...base, viewMode: "doc" })).toBe("");
    expect(
      wantedRowFields({ ...base, viewMode: "doc", textFilters: { c: "x" }, sortFieldId: "g" })
    ).toBe("c,g");
    expect(wantedRowFields({ ...base, viewMode: "doc", keyword: "지원비" })).toBe(ALL_ROW_FIELDS);
    expect(rowFieldsQuery("form1", "")).toEqual({ form: "form1", fields: "" });
    // 표 보기에서 받은 행으로 문서 보기 목록을 그대로 쓴다
    expect(rowFieldsCover("a,b", "")).toBe(true);
  });

  test("키워드 검색은 숨긴 칸도 찾으므로 전체", () => {
    expect(wantedRowFields({ ...base, keyword: "지원비" })).toBe(ALL_ROW_FIELDS);
    expect(wantedRowFields({ ...base, keyword: "  " })).toBe("a,b");
  });

  test("필터·정렬에 쓰는 칸을 더한다", () => {
    expect(
      wantedRowFields({
        ...base,
        textFilters: { c: "x", d: " ", _respondentName: "김" },
        dateFilters: { e: { from: "2026-01-01", to: "" }, f: { from: "", to: "" } },
        sortFieldId: "g",
      })
    ).toBe("a,b,c,e,g");
  });

  test("_로 시작하는 정렬 키는 칸이 아니다", () => {
    expect(wantedRowFields({ ...base, sortFieldId: "_submittedAt" })).toBe("a,b");
  });
});

describe("rowFieldsCover", () => {
  test("아직 안 받았으면 아니다", () => {
    expect(rowFieldsCover(null, "a")).toBe(false);
  });
  test("전체를 받았으면 무엇이든 된다", () => {
    expect(rowFieldsCover(ALL_ROW_FIELDS, "a,b")).toBe(true);
    expect(rowFieldsCover(ALL_ROW_FIELDS, ALL_ROW_FIELDS)).toBe(true);
  });
  test("일부만 받았으면 전체는 안 된다", () => {
    expect(rowFieldsCover("a,b", ALL_ROW_FIELDS)).toBe(false);
  });
  test("받은 칸에 다 들어 있어야 한다", () => {
    expect(rowFieldsCover("a,b,c", "a,c")).toBe(true);
    expect(rowFieldsCover("a,b", "a,d")).toBe(false);
    expect(rowFieldsCover("a", "")).toBe(true);
  });
});

describe("rowFieldsQuery", () => {
  test("전체면 fields를 보내지 않는다", () => {
    expect(rowFieldsQuery("f1", ALL_ROW_FIELDS)).toEqual({ form: "f1" });
    expect(rowFieldsQuery("f1", "a,b")).toEqual({ form: "f1", fields: "a,b" });
  });
});
