/**
 * 결재 목록의 제출일 검색·날짜 필터, 발급번호의 연도. 골든은 서울을 상수로 쓰던 때의 출력이다.
 */
import fs from "node:fs";
import path from "node:path";
import { SUBMITTED_AT_FILTER_KEY, buildApprovalListPage, rowMatchesFieldFilters, rowMatchesKeyword } from "../../src/utils/sheetApprovalList.js";
import { SERVER_ZONES, useServerZone } from "../services/_serverZones.js";

const golden = JSON.parse(fs.readFileSync(path.join(__dirname, "__fixtures__", "sheetApprovalDates.golden.json"), "utf8"));
const NY = "America/New_York";
const fields = [{ _id: "d1", label: "날", type: "date" }, { _id: "t1", label: "글", type: "text" }];
// 제출일 검색은 Intl이 적는 글(「오전 12:05」 꼴)에 기댄다. 그 글은 Node의 ICU 판마다 달라 골든으로 얼릴 수 없으므로,
// 서울을 상수로 쓰던 옛 식을 여기서 그대로 돌려 견준다.
const DAY = { year: "numeric", month: "2-digit", day: "2-digit", weekday: "short", hour: "2-digit", minute: "2-digit" };
const labelIn = (zone) => new Intl.DateTimeFormat("ko-KR", { ...DAY, timeZone: zone });
const OLD_LABEL = labelIn("Asia/Seoul");
const oldKeywordMatch = (submittedAt, keyword) => {
  const date = new Date(submittedAt);
  const kw = keyword.trim().toLowerCase();
  return date.toISOString().toLowerCase().includes(kw) || OLD_LABEL.format(date).toLowerCase().includes(kw);
};

describe.each(SERVER_ZONES)("서버 시간대 %s", (serverZone) => {
  useServerZone(serverZone);

  test("서울: 제출일 검색과 날짜 필터가 골든과 같다", () => {
    expect(golden.rows.length).toBe(160);
    golden.rows.forEach((item, index) => {
      const row = { _submittedAt: item.asDate ? new Date(item.submittedAt) : item.submittedAt, data: { d1: item.cell } };
      for (const zone of [undefined, "Asia/Seoul"]) {
        expect([index, golden.keywords.map((kw) => rowMatchesKeyword({ ...row, data: {} }, kw, [], zone))]).toEqual([index, golden.keywords.map((kw) => oldKeywordMatch(item.submittedAt, kw))]);
        expect(item.ranges.map((range) => rowMatchesFieldFilters(row, {}, { [SUBMITTED_AT_FILTER_KEY]: range }, fields, zone))).toEqual(item.submitted);
        expect(item.cellRanges.map((range) => rowMatchesFieldFilters(row, {}, { d1: range }, fields, zone))).toEqual(item.cells);
      }
    });
  });

  test("뉴욕: 제출일은 뉴욕 날짜·시각으로 찾는다", () => {
    // 12월 24일 03:30Z = 뉴욕 12월 23일 오후 10:30, 서울 12월 24일 오후 12:30
    const row = { _id: "r1", _submittedAt: "2026-12-24T03:30:00.000Z", data: {} };
    const on = (day, zone) => rowMatchesFieldFilters(row, {}, { [SUBMITTED_AT_FILTER_KEY]: { from: day, to: day } }, fields, zone);
    expect([on("2026-12-23", NY), on("2026-12-24", NY)]).toEqual([true, false]);
    expect([on("2026-12-23"), on("2026-12-24")]).toEqual([false, true]);
    expect(rowMatchesKeyword(row, "12. 23.", [], NY)).toBe(true);
    // 시각 글은 ICU 판마다 달라, 뉴욕으로 적은 글의 끝(시각 부분)을 그 자리에서 얻어 찾는다
    const nyClock = labelIn(NY).format(new Date(row._submittedAt)).split(" ").slice(-2).join(" ");
    expect(rowMatchesKeyword(row, nyClock, [], NY)).toBe(true);
    expect(rowMatchesKeyword(row, nyClock, [])).toBe(false);
    const page = (zone) =>
      buildApprovalListPage([row], fields, { inbox: "all", sort: "submittedDesc", skip: 0, limit: 10, q: "", textFilters: {}, dateFilters: { [SUBMITTED_AT_FILTER_KEY]: { from: "2026-12-23", to: "2026-12-23" } }, zone });
    expect([page(NY).stats.rowCount, page(undefined).stats.rowCount]).toEqual([1, 0]);
  });
});
