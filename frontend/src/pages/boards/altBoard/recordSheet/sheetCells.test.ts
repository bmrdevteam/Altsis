import { TAltFormField } from "types/altForm";
import { fieldColumn, parseCell, parseTsv, pasteCells, rangeStats, sheetColumn } from "./sheetCells";
import { formatSheetDateText } from "./sheetDateText";

const col = (type: string, extra = {}) => fieldColumn({ _id: "f", label: "항목", type, ...extra } as unknown as TAltFormField);

test("결재·서명·파일처럼 글자로 못 고치는 항목은 잠근다", () => {
  for (const type of ["approval", "signature", "file", "checkbox", "docResponse", "aiChat"]) {
    expect(col(type).kind).toBe("locked");
  }
  expect(col("textarea").kind).toBe("text");
  expect(col("radio", { options: ["가", 1] }).options).toEqual(["가", "1"]);
});

test("응답자와 제출 시각은 다른 잠긴 열보다 넓다", () => {
  const plain = sheetColumn("_score", "점수").width;
  expect(sheetColumn("_respondent", "응답자").width).toBeGreaterThan(plain);
  expect(sheetColumn("_submittedAt", "제출 시각").width).toBeGreaterThan(plain);
});

test("엑셀에서 온 숫자·날짜·시각을 저장할 값으로 바꾼다", () => {
  expect(parseCell(col("number"), " 1,234 ")).toEqual({ ok: true, value: 1234, text: "1234" });
  expect(parseCell(col("number"), "많이")).toEqual({ ok: false, reason: "number" });
  expect(parseCell(col("date"), "2026. 10. 5. (월)")).toMatchObject({ value: "2026-10-05" });
  expect(parseCell(col("time"), "9:05")).toMatchObject({ value: "09:05" });
  expect(parseCell(col("time"), "25:00")).toEqual({ ok: false, reason: "time" });
  expect(parseCell(col("select", { options: ["과학"] }), "체육")).toEqual({ ok: false, reason: "choice" });
  expect(parseCell(col("number"), "")).toEqual({ ok: true, value: null, text: "" });
  expect(parseCell(col("text"), " 들여 쓴 글")).toMatchObject({ value: " 들여 쓴 글" });
});

test("없는 날짜는 받지 않는다", () => {
  expect(formatSheetDateText("20240229")).toBe("2024-02-29");
  expect(formatSheetDateText("2026-02-29")).toBeNull();
  expect(formatSheetDateText("10월 5일")).toBeNull();
});

test("칸 안의 줄바꿈·탭·따옴표를 살려 나눈다", () => {
  expect(parseTsv('가\t"둘째\n줄"\r\n"말 ""따옴표"""\t나\r\n')).toEqual([
    ["가", "둘째\n줄"],
    ['말 "따옴표"', "나"],
  ]);
  expect(parseTsv('"인용" 뒤 글')).toEqual([['"인용" 뒤 글']]);
  expect(parseTsv("하나")).toEqual([["하나"]]);
});

test("붙여넣기는 잠긴 열과 표 밖을 건너뛰고, 넓게 고르면 되풀이해 채운다", () => {
  const columns = [col("text"), sheetColumn("_respondent", "응답자"), col("number")];
  const at = (top: number, left: number, bottom = top, right = left) => ({ top, left, bottom, right });
  expect(pasteCells([["a", "b", "c", "d"]], at(1, 0), columns, 2)).toEqual([
    { row: 1, col: 0, text: "a" },
    { row: 1, col: 2, text: "c" },
  ]);
  expect(pasteCells([["a"], ["b"]], at(1, 0), columns, 2)).toHaveLength(1);
  expect(pasteCells([["7"]], at(0, 2, 2, 2), columns, 3).map((c) => c.text)).toEqual(["7", "7", "7"]);
});

test("합계·평균은 숫자 항목만 센다", () => {
  const columns = [col("text"), col("number")];
  const texts = [["2026", "1"], ["", "2.5"], ["글", ""]];
  expect(rangeStats(texts, { top: 0, left: 0, bottom: 2, right: 1 }, columns)).toEqual({ count: 4, sum: 3.5, average: 1.75 });
  expect(rangeStats(texts, { top: 0, left: 0, bottom: 2, right: 0 }, columns)).toEqual({ count: 2, sum: null, average: null });
});
