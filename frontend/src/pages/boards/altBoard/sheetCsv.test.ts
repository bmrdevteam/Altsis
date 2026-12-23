import { parseCsvText, sheetCsvRows } from "./sheetCsv";

test("따옴표 안 줄바꿈은 한 칸이고, 응답자 아이디와 제출일을 읽는다(#2614)", () => {
  const text = '\uFEFF#,응답자,이름,소감,제출일\r\n1,김하늘(kim),하늘,"첫 줄\n둘째 줄, 쉼표",2026-12-20 09:30\r\n';
  expect(parseCsvText(text)).toHaveLength(2);
  expect(sheetCsvRows(text)).toEqual([{ data: { 이름: "하늘", 소감: "첫 줄\n둘째 줄, 쉼표" }, respondentId: "kim", submittedAt: "2026-12-20 09:30" }]);
});
