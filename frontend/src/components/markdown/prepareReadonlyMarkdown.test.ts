import { prepareReadonlyMarkdown } from "./prepareReadonlyMarkdown";

describe("prepareReadonlyMarkdown", () => {
  test("멘션을 칩 태그로 바꾸고 이름·아이디를 이스케이프한다", () => {
    const out = prepareReadonlyMarkdown('@[홍"길동](user<1>) 확인');
    expect(out).toContain('data-type="mention"');
    expect(out).toContain("data-id=\"user&lt;1&gt;\"");
    expect(out).toContain("&quot;");
    expect(out).not.toContain("@[");
  });

  test("콜아웃을 상자 태그로 바꾼다", () => {
    const out = prepareReadonlyMarkdown("> [!NOTE]\n> 참고");
    expect(out).toContain('data-callout="NOTE"');
    expect(out).toContain("md-callout-body");
  });

  test("코드 안의 멘션·콜아웃 모양은 그대로 둔다", () => {
    const md = "```\n@[홍길동](u1)\n> [!NOTE]\n```";
    expect(prepareReadonlyMarkdown(md)).toBe(md);
  });

  test("빈 글은 빈 글", () => {
    expect(prepareReadonlyMarkdown("")).toBe("");
  });
});
