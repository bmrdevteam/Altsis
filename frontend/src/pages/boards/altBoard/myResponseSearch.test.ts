import {
  matchesResponseQuery,
  responseQueryWords,
  responseSearchText,
} from "./myResponseSearch";

const fields = [
  { _id: "title", type: "text", permission: "respondent" },
  { _id: "body", type: "docResponse", permission: "respondent" },
  { _id: "kind", type: "select", permission: "respondent" },
  { _id: "approval", type: "approval", permission: "respondent" },
  { _id: "files", type: "file", permission: "respondent" },
  { _id: "memo", type: "textarea", permission: "owner" },
];

describe("responseSearchText", () => {
  test("제목·본문·선택 답을 소문자 한 줄로 모은다", () => {
    const text = responseSearchText(
      { title: "현장 체험 학습", body: "## 일정\n\n버스 **대절**", kind: "Trip" },
      fields
    );
    expect(text).toBe("현장 체험 학습 일정 버스 대절 trip");
  });

  test("결재·파일·관리자 칸과 그림 데이터, 태그는 뺀다", () => {
    const text = responseSearchText(
      {
        title: "예산",
        body: '<p>견적</p>![](data:image/png;base64,AAAABBBBCCCC==)',
        approval: { steps: [{ userName: "교장" }] },
        files: [{ name: "견적서.pdf" }],
        memo: "비공개 메모",
      },
      fields
    );
    expect(text).toBe("예산 견적");
  });

  test("덧붙인 글(날짜 표시)도 함께 찾는다", () => {
    const text = responseSearchText({}, fields, ["12월 16일 제출"]);
    expect(text).toBe("12월 16일 제출");
  });
});

describe("matchesResponseQuery", () => {
  const text = responseSearchText(
    { title: "현장 체험 학습", body: "버스 대절 요청" },
    fields
  );

  test("낱말이 모두 들어 있어야 맞는다", () => {
    expect(matchesResponseQuery(text, responseQueryWords("체험 버스"))).toBe(true);
    expect(matchesResponseQuery(text, responseQueryWords("체험 기차"))).toBe(false);
  });

  test("빈 검색어는 모두 맞는다", () => {
    expect(responseQueryWords("   ")).toEqual([]);
    expect(matchesResponseQuery(text, [])).toBe(true);
  });

  test("대소문자와 띄어쓰기 차이는 무시한다", () => {
    expect(responseQueryWords("  TRIP   Plan ")).toEqual(["trip", "plan"]);
  });
});
