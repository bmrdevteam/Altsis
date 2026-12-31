import { addArchiveTotals, addPointTotals } from "./rowTotals";

test("소수를 더해도 끝자리가 길어지지 않는다", () => {
  const rows: any[] = [{ 시간: 0.1 }, { 시간: "0.2" }, { 시간: "" }];
  addArchiveTotals(rows, [{ label: "시간", type: "input-number", total: true, runningTotal: true }]);
  expect(rows.map((row) => row["시간[누계합산]"])).toEqual([0.1, 0.3, 0.3]);
  expect(rows.map((row) => row["시간[합산]"])).toEqual([0.3, 0.3, 0.3]);
});

test("글을 이을 때 빈칸은 비워 둔다", () => {
  const rows: any[] = [{ 내용: "가" }, {}, { 내용: null }, { 내용: "나" }];
  addArchiveTotals(rows, [{ label: "내용", type: "input", total: true }]);
  expect(rows[0]["내용[합산]"]).toBe("가나");
});

test("단위수는 가려진 줄이 있어도 끝까지 더하고, 셀 값이 없으면 비운다", () => {
  const rows: any[] = [{ "1학기 단위수": 3, "2학기 단위수": "이수" }, { "1학기 단위수": null }, { "1학기 단위수": "2" }];
  addPointTotals(rows);
  expect(rows.map((row) => row["1학기 단위수[합산]"])).toEqual([5, 5, 5]);
  expect(rows[0]["2학기 단위수[합산]"]).toBe("");
});
