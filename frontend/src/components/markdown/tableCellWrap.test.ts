import { join } from "path";
import { compile } from "sass";

/** jsdom은 칸 너비를 재지 않는다. 칸이 글자 하나까지 줄어도 된다고 하는 규칙이 화면 규칙에 돌아오지 않았는지 본다. */
const { css } = compile(join(__dirname, "markdown.module.scss"));
const screenCss = css.replace(/@media print\s*\{(?:[^{}]*\{[^{}]*\})*\s*\}/g, "");
const rulesFor = (selector: RegExp) =>
  [...screenCss.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, head]) => selector.test(head)).map(([, , body]) => body).join("\n");

describe("표 칸의 줄바꿈", () => {
  it("읽는 화면의 칸은 낱말보다 좁아지지 않는다", () => {
    const cell = rulesFor(/\.markdown table td\s*$/);
    expect(cell).toContain("word-break: keep-all");
    expect(cell).not.toMatch(/overflow-wrap:\s*anywhere|word-break:\s*break-(word|all)/);
  });

  it("긴 주소와 코드는 칸을 넓히지 않고 끊는다", () => {
    expect(rulesFor(/\.markdown table td (a|code)/)).toContain("overflow-wrap: anywhere");
  });

  it("에디터의 칸도 전역 규칙으로 글자마다 쪼개지지 않는다", () => {
    expect(rulesFor(/\.tiptapContent .*table td\s*$/)).toContain("word-break: normal");
  });
});
