import { stripLeadingTitleHeading } from "./docsFormat";

describe("stripLeadingTitleHeading", () => {
  it("제목과 같은 첫 큰 제목을 뺀다", () => {
    expect(stripLeadingTitleHeading("# 하루\n\n본문", "하루")).toBe("본문");
    expect(stripLeadingTitleHeading("\n#  하루  \n본문", " 하루 ")).toBe(
      "본문",
    );
    expect(stripLeadingTitleHeading("# 하루", "하루")).toBe("");
  });

  it("꾸밈이 붙은 제목도 보이는 글이 같으면 뺀다", () => {
    expect(
      stripLeadingTitleHeading("# **하루  기록**\n\n본문", "하루 기록"),
    ).toBe("본문");
    expect(
      stripLeadingTitleHeading(
        '<h1 style="text-align: center">하루</h1>\n\n본문',
        "하루",
      ),
    ).toBe("본문");
    expect(stripLeadingTitleHeading("하루\n===\n본문", "하루")).toBe("본문");
  });

  it("제목과 다르거나 큰 제목이 아니면 그대로 둔다", () => {
    expect(stripLeadingTitleHeading("# 다른 글\n본문", "하루")).toBe(
      "# 다른 글\n본문",
    );
    expect(stripLeadingTitleHeading("## 하루\n본문", "하루")).toBe(
      "## 하루\n본문",
    );
    expect(stripLeadingTitleHeading("본문\n# 하루", "하루")).toBe(
      "본문\n# 하루",
    );
  });

  it("제목이나 본문이 비면 그대로 돌려준다", () => {
    expect(stripLeadingTitleHeading("# 하루", "")).toBe("# 하루");
    expect(stripLeadingTitleHeading("", "하루")).toBe("");
  });
});
