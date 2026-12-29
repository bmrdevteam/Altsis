import { codeFence, escapeMarkdownText } from "./markdownTextEscape";

const middle = { blockStart: false, afterHardBreak: false, inPipeTable: false };
const blockStart = { ...middle, blockStart: true };
const afterBreak = { ...middle, afterHardBreak: true };
const inTable = { ...middle, inPipeTable: true };

describe("escapeMarkdownText", () => {
  test("엔티티 모양 글자의 &만 바꾼다", () => {
    expect(escapeMarkdownText("A&B &amp; &lt; &#39; &#x27;", middle)).toBe(
      "A&B &amp;amp; &amp;lt; &amp;#39; &amp;#x27;"
    );
  });

  test("블록 첫머리의 `1)`은 목록이 되지 않게 한다", () => {
    expect(escapeMarkdownText("1) 번호", blockStart)).toBe("1&#41; 번호");
    expect(escapeMarkdownText("12)", blockStart)).toBe("12&#41;");
  });

  test("블록 첫머리의 `1.`과 `-`는 기본 직렬화에 맡긴다", () => {
    expect(escapeMarkdownText("1. 번호", blockStart)).toBe("1. 번호");
    expect(escapeMarkdownText("- 줄", blockStart)).toBe("- 줄");
  });

  test("글 가운데에서는 바꾸지 않는다", () => {
    expect(escapeMarkdownText("1) 번호 - 줄 # 표", middle)).toBe(
      "1) 번호 - 줄 # 표"
    );
    expect(escapeMarkdownText("1)번호", blockStart)).toBe("1)번호");
  });

  test("강제 줄바꿈 뒤에서는 목록·제목 기호를 모두 지킨다", () => {
    expect(escapeMarkdownText("1. 필기구", afterBreak)).toBe("1&#46; 필기구");
    expect(escapeMarkdownText("2) 도시락", afterBreak)).toBe("2&#41; 도시락");
    expect(escapeMarkdownText("- 물병", afterBreak)).toBe("&#45; 물병");
    expect(escapeMarkdownText("+ 간식", afterBreak)).toBe("&#43; 간식");
    expect(escapeMarkdownText("# 표시", afterBreak)).toBe("&#35; 표시");
  });

  test("파이프 표 안에서는 세로줄을 지킨다", () => {
    expect(escapeMarkdownText("가|나", inTable)).toBe("가&#124;나");
    expect(escapeMarkdownText("가|나", middle)).toBe("가|나");
  });
});

describe("codeFence", () => {
  test("기본은 백틱 세 개다", () => {
    expect(codeFence("const a = 1;")).toBe("```");
    expect(codeFence("`a` ``b``")).toBe("```");
  });

  test("코드 안의 가장 긴 백틱보다 하나 길다", () => {
    expect(codeFence("```\n안쪽\n```")).toBe("````");
    expect(codeFence("````")).toBe("`````");
  });
});
