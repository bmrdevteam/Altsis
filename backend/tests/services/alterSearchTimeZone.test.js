/**
 * 통합 검색 표의 시각 칸은 학교 시간대로 적는다(T7).
 * 「서울 학원은 글자까지 같다」는 tests/tz/checkSeoulGolden.mjs가 옛 식과 견준다 — 여기는 시간대를 저장한 학원을 본다.
 */
import { searchEventTimeText, searchTimeColumns, searchTimeText } from "../../src/services/alterSearchSql.js";
import { mapOneFormSearchRow } from "../../src/services/alterSearchCatalog.js";
import { CALENDAR_TABLE, FORMS_TABLE } from "../../src/services/alterSearchTables.js";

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

  test("일정 표: 시각이 있는 일정은 학교 시각, 종일 일정은 날짜만", () => {
    // 서울 12/24 10:00에 시작하는 일정
    expect(searchEventTimeText(new Date("2026-12-24T01:00:00.000Z"), false)).toBe("2026-12-24 10:00");
    expect(searchEventTimeText(new Date("2026-12-24T01:00:00.000Z"), false, NY)).toBe("2026-12-23 20:00");
    // 종일 일정(UTC 0시 정각으로 저장): 어느 학교 시간대에서도 그 날짜다 — 순간으로 풀면 뉴욕에서 하루 앞 날이 된다
    expect(searchEventTimeText(new Date("2026-12-24T00:00:00.000Z"), true)).toBe("2026-12-24");
    expect(searchEventTimeText(new Date("2026-12-24T00:00:00.000Z"), true, NY)).toBe("2026-12-24");
    // UTC 0시가 아닌 값으로 저장된 종일 일정(서울 0시)은 학교 날짜로 읽는다
    expect(searchEventTimeText(new Date("2026-12-23T15:00:00.000Z"), true)).toBe("2026-12-24");
    // 종일이 아닌데 마침 UTC 0시(서울 09:00)인 일정은 순간이다
    expect(searchEventTimeText(new Date("2026-12-24T00:00:00.000Z"), false)).toBe("2026-12-24 09:00");
    expect(searchEventTimeText(undefined, true)).toBe("");
    expect(searchEventTimeText("틀린 글", true)).toBe("틀린 글");
  });

  test("일정 표를 글자로 정렬하면 시간 순이다(종일 일정은 그날 맨 앞)", () => {
    const events = [
      { at: "2026-12-25T00:00:00.000Z", allDay: true },
      { at: "2026-12-24T01:00:00.000Z", allDay: false },
      { at: "2027-01-02T03:00:00.000Z", allDay: false },
      { at: "2026-12-24T00:00:00.000Z", allDay: true },
      { at: "2026-12-25T10:00:00.000Z", allDay: false },
    ];
    const texts = events.map((e) => searchEventTimeText(new Date(e.at), e.allDay)).sort();
    expect(texts).toEqual(["2026-12-24", "2026-12-24 10:00", "2026-12-25", "2026-12-25 19:00", "2027-01-02 12:00"]);
  });

  test("일정 표의 시작·끝 칸 설명도 학교 시간대를 따른다", () => {
    expect(searchTimeColumns(CALENDAR_TABLE.columns)).toBe(CALENDAR_TABLE.columns);
    const byName = Object.fromEntries(searchTimeColumns(CALENDAR_TABLE.columns, NY).map((col) => [col.name, col.comment]));
    expect([byName.start, byName.end]).toEqual([`시작 시각(학교 시간 ${NY}). 종일이면 날짜만`, `종료 시각(학교 시간 ${NY}). 종일이면 날짜만`]);
  });

  test("칸 설명의 「(한국)」은 다른 시간대 학원에서만 바뀐다", () => {
    expect(searchTimeColumns(FORMS_TABLE.columns)).toBe(FORMS_TABLE.columns);
    const created = searchTimeColumns(FORMS_TABLE.columns, NY).find((col) => col.name === "created_at");
    expect(created.comment).toBe(`만든 시각(학교 시간 ${NY})`);
    expect(FORMS_TABLE.columns.find((col) => col.name === "created_at").comment).toBe("만든 시각(한국)");
    expect(searchTimeColumns(FORMS_TABLE.columns, NY).filter((col, i) => col !== FORMS_TABLE.columns[i])).toHaveLength(1);
  });
});
