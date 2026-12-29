import i18n from "i18n";
import { sheetAlterLabel } from "./boardAlterContext";
import { CSV_HEADER, csvT, isCsvMetaHeader, parseCsvText, sanitizeForCsvExport, sheetCsvRows } from "./sheetCsv";

afterEach(async () => {
  await i18n.changeLanguage("ko");
});

describe("기록 CSV의 파일 형식", () => {
  test("머리글은 화면 언어와 상관없이 같다 — 내보낸 파일을 다시 가져올 수 있어야 한다", async () => {
    await i18n.changeLanguage("en");
    expect(Object.values(CSV_HEADER)).toEqual(["#", "응답자", "점수", "총점", "평가상태", "제출일"]);
  });

  test("칸에 적는 상태 글자도 화면 언어와 상관없이 한국어", async () => {
    await i18n.changeLanguage("en");
    expect([csvT("sheet.cell.approved"), csvT("sheet.cell.rejected"), csvT("sheet.cell.pending")]).toEqual(["승인", "반려", "대기"]);
    expect([csvT("sheet.assess.finalized"), csvT("sheet.assess.pending")]).toEqual(["확정", "채점 대기"]);
  });

  test("가져올 때 번호·응답자·제출일 칸은 값으로 읽지 않는다", () => {
    expect(["#", "응답자", "제출일"].every(isCsvMetaHeader)).toBe(true);
    expect(["점수", "이름", ""].some(isCsvMetaHeader)).toBe(false);
  });

  test("무거운 데이터는 표시로 바꾸고 글은 남긴다", () => {
    expect(sanitizeForCsvExport("앞 ![그림](data:image/png;base64,AAAA) 뒤")).toBe("앞 [이미지] 뒤");
    expect(sanitizeForCsvExport("[파일](data:application/pdf;base64,AAAA)")).toBe("[첨부데이터]");
    expect(sanitizeForCsvExport('<p>첫 줄</p><img src="data:image/png;base64,AAAA"><p>둘째 줄</p>')).toBe(
      "첫 줄\n[이미지]\n둘째 줄"
    );
  });
});

test("기록 화면의 Alter 이름은 전과 같은 글자", () => {
  expect(sheetAlterLabel("과학", "실험 보고", true)).toBe("과학 · 실험 보고");
  expect(sheetAlterLabel(undefined, "", true)).toBe("응답 기록");
  expect(sheetAlterLabel("과학", undefined, false)).toBe("응답 기록");
});

test("따옴표 안 줄바꿈은 한 칸이고, 응답자 아이디와 제출일을 읽는다(#2614)", () => {
  const text = '\uFEFF#,응답자,이름,소감,제출일\r\n1,김하늘(kim),하늘,"첫 줄\n둘째 줄, 쉼표",2026-12-20 09:30\r\n';
  expect(parseCsvText(text)).toHaveLength(2);
  expect(sheetCsvRows(text)).toEqual([{ data: { 이름: "하늘", 소감: "첫 줄\n둘째 줄, 쉼표" }, respondentId: "kim", submittedAt: "2026-12-20 09:30" }]);
});
