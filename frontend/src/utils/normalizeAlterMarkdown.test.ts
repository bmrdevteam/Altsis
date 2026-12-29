import normalizeAlterMarkdown, { fenceBareUrls, trimBareUrl } from "./normalizeAlterMarkdown";

describe("normalizeAlterMarkdown", () => {
  test("trims spaced emphasis into strong HTML", () => {
    expect(normalizeAlterMarkdown("** 텍스트 **")).toBe(
      "<strong>텍스트</strong>"
    );
  });

  test("wraps inline HTML tags in strong without splitting them", () => {
    const out = normalizeAlterMarkdown("- **`</a>`** : 링크가 끝났다는 표시");
    expect(out).toContain("<strong>`</a>`</strong>");
    expect(out).not.toContain("</strong></a><strong>");
  });

  test("leaves emphasis inside fenced code unchanged", () => {
    const src = ["```md", "** 텍스트 **", "```"].join("\n");
    expect(normalizeAlterMarkdown(src)).toBe(src);
  });

  test("문단 안의 한 줄 바꿈을 줄바꿈으로 남긴다(2026-12-11 5차 측정: 3줄 문자가 한 줄로 붙음)", () => {
    expect(normalizeAlterMarkdown("공개수업 안내드립니다.\n일시: 12월 17일(목) 2교시\n장소: 2층 과학실")).toBe(
      "공개수업 안내드립니다.  \n일시: 12월 17일(목) 2교시  \n장소: 2층 과학실"
    );
  });

  test("목록·표·빈 줄 문단은 그대로 둔다", () => {
    expect(normalizeAlterMarkdown("- 하나\n- 둘")).toBe("- 하나\n- 둘");
    expect(normalizeAlterMarkdown("| a | b |\n| - | - |\n| 1 | 2 |")).toBe("| a | b |\n| - | - |\n| 1 | 2 |");
    expect(normalizeAlterMarkdown("첫 문단\n\n둘째 문단")).toBe("첫 문단\n\n둘째 문단");
    expect(normalizeAlterMarkdown("## 제목\n본문")).toBe("## 제목\n본문");
  });

  test("번호 목록이 이어지면 항목을 제목으로 바꾸지 않는다 (#710)", () => {
    const src = [
      "1. 사랑04 학생에게 과학·수학·국어의 기초 개념을 짧은 단위로 나누어 다시 지도하고, 이해도를 확인합니다.",
      "2. 수학은 오답을 함께 분석한 뒤 유사 문제를 단계적으로 풀게 합니다.",
      "3. 출석률이 낮은 학생은 결석한 차시를 따로 챙깁니다.",
    ].join("\n");
    expect(normalizeAlterMarkdown(src)).not.toContain("###");
  });

  test("번호 항목 사이의 `### 2.`은 목록 항목으로 되돌린다 (#710)", () => {
    const out = normalizeAlterMarkdown("1. 첫째 계획입니다.\n### 2. 둘째 계획입니다.\n3. 셋째 계획입니다.");
    expect(out).not.toContain("###");
    expect(out).toContain("2. 둘째 계획입니다.");
  });

  test("짧은 제목 아래 불릿이 오면 여전히 제목으로 나눈다", () => {
    expect(normalizeAlterMarkdown("1. 과목별 평균\n- 국어 80점")).toContain("### 1. 과목별 평균");
  });
  test("drops a table whose cells all say there is nothing", () => {
    const src = "맡은 수업이 없습니다.\n\n| 요일 | 과목 |\n|---|---|\n| 정보 없음 | 정보 없음 |";
    expect(normalizeAlterMarkdown(src)).toBe("맡은 수업이 없습니다.");
  });
});

describe("맨 주소의 끝(#1967)", () => {
  it("닫는 괄호와 뒤 조사는 주소에 넣지 않는다", () => {
    expect(fenceBareUrls("(https://example.com/66r)를 추가합니다")).toBe("([https://example.com/66r](https://example.com/66r))를 추가합니다");
    expect(fenceBareUrls("주소 https://example.com/66r로 바꿨어요.")).toBe("주소 [https://example.com/66r](https://example.com/66r)로 바꿨어요.");
    expect(fenceBareUrls("「https://a.kr/x」")).toBe("「[https://a.kr/x](https://a.kr/x)」");
  });
  it("괄호가 짝인 주소와 마크다운 링크는 그대로", () => {
    expect(trimBareUrl("https://ko.wikipedia.org/wiki/A_(B)")).toBe("https://ko.wikipedia.org/wiki/A_(B)");
    expect(fenceBareUrls("[학교](https://example.com/x)를 보세요")).toBe("[학교](https://example.com/x)를 보세요");
    expect(fenceBareUrls("<https://example.com/x>")).toBe("<https://example.com/x>");
  });
});
