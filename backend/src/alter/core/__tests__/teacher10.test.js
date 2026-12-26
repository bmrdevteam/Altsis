import { contractFor, docNote, docSpec } from "../docContracts.js";
import { fitsDocKind } from "../docKind.js";
import { schoolYearNote, scoreScaleNote } from "../gradeFacts.js";
import { wrongTableSums } from "../tableSums.js";
import { doneWriteClaims } from "../unbackedLookup.js";

const GRADES = `| 번호 | 주장 20 | 근거 50 | 표현 30 | 합계 | 순위 |
|---|---|---|---|---|---|
| 1 | 18 | 42 | 26 | 86 | 1 |
| 2 | 12 | 10 | 12 | 34 | 3 |
| 3 | 2 | 2 | 8 | **14** | 4 |
| 4 | 17 | 33 | 21 | 71 | 2 |`;

describe("표의 합계", () => {
  it("맞게 셈한 줄로 더하는 열을 알아내 틀린 줄만 짚는다", () => {
    expect(wrongTableSums(GRADES)).toEqual([expect.objectContaining({ label: "3", said: 14, sum: 12 })]);
    expect(wrongTableSums(GRADES.replace("**14**", "12"))).toEqual([]);
  });
  it("더하는 관계가 보이지 않는 표는 건드리지 않는다", () => {
    expect(wrongTableSums("| 반 | 인원 | 평균 | 합계 |\n|---|---|---|---|\n| 1 | 20 | 70 | 1400 |\n| 2 | 21 | 60 | 1260 |")).toEqual([]);
    expect(wrongTableSums("| 품목 | 단가 | 수량 | 합계 |\n|---|---|---|---|\n| 붓 | 3,600원 | 25개 | 90,000원 |")).toEqual([]);
  });
});

describe("나가는 글의 계약", () => {
  it("품의에 든 안내문 인쇄비는 안내문 계약을 부르지 않는다", () => {
    const request = "1학년 출장 건강검진 품의서 써 줘. 안내문 인쇄 40,000원";
    expect(contractFor({ request, title: "1학년 출장 건강검진 운영 품의" })?.signed).toBeFalsy();
    expect(docNote(request)).not.toContain("발행일");
  });
  it("학생 안내문을 넣은 평가 계획에 문의처를 묻지 않고, 안내문은 전과 같다", () => {
    const request = "수행평가 계획 세워 줘. 채점 기준표, 학생 안내문도.";
    expect(docSpec({ request, title: "국어 수행평가 계획", content: "내용" }).ask).toEqual([]);
    expect(contractFor({ request: "운영 계획서와 학부모 안내문 써 줘", title: "학부모 공개수업 안내문" })?.signed).toBe(true);
    expect(contractFor({ request: "겨울방학 안내문 써 줘", title: "겨울방학 생활 안내" })?.signed).toBe(true);
    expect(fitsDocKind({ signed: false }, { title: "품의" })).toBe(true);
  });
});

describe("학년도와 만점", () => {
  const now = new Date("2026-12-26T03:00:00Z");
  it("1~2월 일은 앞 학년도다", () => {
    expect(schoolYearNote("2월 5일 공개수업 계획서", now)).toContain("2026학년도로 씁니다");
    expect(schoolYearNote("2월 5일 공개수업 계획서", new Date("2027-01-10T03:00:00Z"))).toContain("2026학년도로 씁니다");
    expect(schoolYearNote("12월 5일, 11월 3일 행사", now)).toBe("");
  });
  it("만점이 다른 점수를 함께 말할 때만 알린다", () => {
    expect(scoreScaleNote("첨부한 성적 파일로 수행이랑 지필을 더해서")).toContain("득점률");
    expect(scoreScaleNote("수행평가 성적 알려 줘")).toBe("");
  });
});

describe("받은 글을 고쳐 답에 적은 턴", () => {
  it("통째로 적은 긴 답의 「고쳤습니다」는 저장이 아니고, 짧은 답은 전과 같이 본다", () => {
    const body = `${"제1조 자치회는 회장 한 명과 부회장 두 명을 둔다. ".repeat(15)}\n문장을 짧게 고쳤습니다.`;
    expect(doneWriteClaims(body, { given: true })).toEqual([]);
    expect(doneWriteClaims(body)).toHaveLength(1);
    expect(doneWriteClaims("활동을 공개로 바꿨습니다.", { given: true })).toHaveLength(1);
    expect(doneWriteClaims(`${body}\n게시판에 저장했습니다.`, { given: true })).toHaveLength(1);
  });
});
