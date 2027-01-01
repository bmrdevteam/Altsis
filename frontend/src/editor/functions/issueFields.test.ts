import { issueDateExamples, issueLabelOf, issueLocation, parseIssueLocation, readIssueValue, signLocation } from "./issueFields";

const S = "bmrhs";

it("발급 정보 자리만 읽는다", () => {
  expect(parseIssueLocation(issueLocation(S, "no"))).toEqual({ schoolId: S, field: "no" });
  expect(parseIssueLocation(signLocation(S, "직인"))).toEqual({ schoolId: S, field: "sign", sign: "직인" });
  for (const other of [undefined, "", `${S}//archive//인적사항//이름`, `${S}//issue`]) expect(parseIssueLocation(other)).toBeNull();
  expect(issueLabelOf(issueLocation(S, "dateEn"))).toBe("날짜");
  expect(issueLabelOf(signLocation(S, "직인"))).toBe("서명: 직인");
  expect(issueLabelOf(`${S}//archive//인적사항//이름`)).toBeUndefined();
});

it("발급본은 저장된 값, 발급 전은 오늘 날짜와 흐린 이름", () => {
  const sign = { key: "k", originalName: "직인", height: 18 };
  const issued = { [S]: { issueId: "i1", issue: { no: "2024-206", date: "2024년 3월 4일", sign: { 직인: sign } } } };
  expect(readIssueValue(issued, issueLocation(S, "no"))).toEqual({ kind: "text", text: "2024-206" });
  expect(readIssueValue(issued, signLocation(S, "직인"))).toEqual({ kind: "sign", sign, issueId: "i1" });
  expect(readIssueValue(issued, signLocation(S, "없는 서명"))).toEqual({ kind: "none" });

  const live = { [S]: { issue: { date: "2024년 3월 4일", school: "별빛학교", draft: true } } };
  expect(readIssueValue(live, issueLocation(S, "school"))).toEqual({ kind: "text", text: "별빛학교" });
  expect(readIssueValue(live, issueLocation(S, "date"))).toEqual({ kind: "text", text: "2024년 3월 4일" });
  expect(readIssueValue(live, issueLocation(S, "no"))).toEqual({ kind: "slot", label: "문서번호" });
  expect(readIssueValue(undefined, signLocation(S, "직인"))).toEqual({ kind: "slot", label: "서명: 직인" });
  // 이 기능 전에 발급한 문서에는 발급 정보가 없다
  expect(readIssueValue({ [S]: { archive: {} } }, issueLocation(S, "no"))).toEqual({ kind: "none" });
  expect(readIssueValue(live, `${S}//archive//인적사항//이름`)).toBeNull();
});

it("보기로 보이는 날짜는 서버가 찍는 글자와 같다", () => {
  // 서버 쪽 짝: backend/tests/services/docIssueInfo.test.js
  expect(issueDateExamples(new Date("2026-12-28T15:30:00Z"))).toEqual({
    date: "2026년 12월 29일",
    dateDot: "2026. 12. 29.",
    dateEn: "December 29, 2026",
    year: "2026",
    month: "12",
    day: "29",
  });
});
