import normalizeAlterMarkdown from "./normalizeAlterMarkdown";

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
});
