import { Editor } from "@tiptap/core";
import { createMarkdownExtensions } from "./createMarkdownExtensions";
import { TYPED_INLINE_MATH } from "./extensions/mathExtension";
import { markLiteralDollarsInHtml, resolveDollarsInDom } from "./mathDom";
import { serializeEditorMarkdown } from "./serializeEditorMarkdown";

jest.mock("./canvas/CanvasCodeEditor", () => ({
  __esModule: true,
  default: () => null,
}));

const open = (content: string) =>
  new Editor({
    extensions: createMarkdownExtensions({ editable: true }),
    content,
  });

/** 문서를 글자로 본 모양. 수식은 ⟦latex⟧로 적는다. */
const shape = (editor: Editor): string =>
  editor.state.doc.textBetween(0, editor.state.doc.content.size, "¶", (leaf) =>
    leaf.type.name === "mathInline" || leaf.type.name === "mathBlock"
      ? `⟦${leaf.attrs.latex}⟧`
      : ""
  );

describe("불러올 때 달러와 수식 가리기", () => {
  let editor: Editor;
  afterEach(() => editor?.destroy());

  test("마크다운의 $...$는 수식이다", () => {
    editor = open("넓이는 $\\pi r^2$ 이다");
    expect(shape(editor)).toBe("넓이는 ⟦\\pi r^2⟧ 이다");
  });

  test("역슬래시로 적은 달러는 글자다", () => {
    editor = open("입장료 \\$5, 점심 \\$6");
    expect(shape(editor)).toBe("입장료 $5, 점심 $6");
  });

  test("엔티티로 적은 달러는 글자다", () => {
    editor = open("입장료 &#36;5, 점심 &#36;6");
    expect(shape(editor)).toBe("입장료 $5, 점심 $6");
  });

  test("글자 달러와 수식이 한 줄에 있어도 가린다", () => {
    editor = open("값 \\$5 $x^2$ 값 \\$6");
    expect(shape(editor)).toBe("값 $5 ⟦x^2⟧ 값 $6");
  });

  test("예전 글: HTML 문단 안에 글자로 적힌 수식은 수식이 된다", () => {
    editor = open('<p style="text-align: center">넓이 $x^2$ 이다</p>');
    expect(shape(editor)).toBe("넓이 ⟦x^2⟧ 이다");
  });

  test("예전 글: HTML 표 칸 안에 글자로 적힌 수식은 수식이 된다", () => {
    editor = open(
      '<table><tbody><tr><td style="background-color: #ffec99"><p>값 $a+b$</p></td></tr></tbody></table>'
    );
    expect(shape(editor)).toContain("값 ⟦a+b⟧");
  });

  test("예전 글: HTML 문단 전체가 $$...$$이면 블록 수식이 된다", () => {
    editor = open('<p style="text-align: center">$$ E = mc^2 $$</p>\n\n다음');
    expect(shape(editor)).toBe("⟦E = mc^2⟧¶다음");
  });

  test("마크다운의 $$ 블록 수식은 그대로 수식이다", () => {
    editor = open("$$\n\\frac{a}{b}\n$$");
    expect(shape(editor)).toBe("⟦\\frac{a}{b}⟧");
  });

  test("인라인 코드와 코드 블록 안의 달러는 건드리지 않는다", () => {
    editor = open("`$x$` 와\n\n```\n$y$\n```");
    expect(shape(editor)).toBe("$x$ 와¶$y$");
  });

  test("짝이 없는 달러는 글자다", () => {
    editor = open("가격은 $5 입니다");
    expect(shape(editor)).toBe("가격은 $5 입니다");
  });

  test("글자 달러는 저장하면 엔티티로 나가고 다시 열어도 글자다", () => {
    editor = open("입장료 \\$5, 점심 \\$6");
    const saved = serializeEditorMarkdown(editor);
    expect(saved).toBe("입장료 &#36;5, 점심 &#36;6");
    editor.destroy();
    editor = open(saved);
    expect(shape(editor)).toBe("입장료 $5, 점심 $6");
  });
});

describe("resolveDollarsInDom", () => {
  const run = (html: string): string => {
    const root = document.createElement("div");
    root.innerHTML = html;
    resolveDollarsInDom(root);
    return root.innerHTML;
  };

  test("달러가 없으면 손대지 않는다", () => {
    expect(run("<p>보통 글</p>")).toBe("<p>보통 글</p>");
  });

  test("글자 달러 표시를 떼고 옆 글자와 합친다", () => {
    expect(run('<p>값 <span data-literal-dollar="">$</span>5</p>')).toBe(
      "<p>값 $5</p>"
    );
  });

  test("표시가 붙은 달러는 수식의 짝이 되지 않는다", () => {
    expect(
      run(
        '<p><span data-literal-dollar="">$</span>5 와 <span data-literal-dollar="">$</span>6</p>'
      )
    ).toBe("<p>$5 와 $6</p>");
  });

  test("이미 수식인 요소 안의 글자는 다시 바꾸지 않는다", () => {
    const html = '<p><span data-math-inline="" data-latex="x">$x$</span></p>';
    expect(run(html)).toBe(html);
  });

  test("수식의 특수문자를 속성에 안전하게 담는다", () => {
    const root = document.createElement("div");
    root.innerHTML = "<p>$a &lt; b$</p>";
    resolveDollarsInDom(root);
    expect(root.querySelector("[data-math-inline]")?.getAttribute("data-latex")).toBe(
      "a < b"
    );
  });
});

describe("markLiteralDollarsInHtml", () => {
  const MARK = '<span data-literal-dollar="">$</span>';

  test("달러가 없으면 같은 문자열을 돌려준다", () => {
    const html = '<p style="text-align: center">보통 글</p>';
    expect(markLiteralDollarsInHtml(html)).toBe(html);
  });

  test("글자 달러에만 표시를 붙인다", () => {
    expect(markLiteralDollarsInHtml("값 $5 와 <strong>$6</strong>")).toBe(
      `값 ${MARK}5 와 <strong>${MARK}6</strong>`
    );
  });

  test("수식 요소와 코드 안의 달러, 속성 안의 달러는 그대로 둔다", () => {
    const math = '<span data-math-inline="" data-latex="x^2">$x^2$</span>';
    expect(markLiteralDollarsInHtml(`${math} 값 $5`)).toBe(`${math} 값 ${MARK}5`);
    expect(markLiteralDollarsInHtml("<code>$a</code> $b")).toBe(
      `<code>$a</code> ${MARK}b`
    );
    expect(markLiteralDollarsInHtml('<a href="https://example.com/?p=$1">글</a>')).toBe(
      '<a href="https://example.com/?p=$1">글</a>'
    );
  });

  test("수식 뒤에 오는 보통 span의 달러에는 표시를 붙인다", () => {
    const math = '<span data-math-inline="" data-latex="x">$x$</span>';
    expect(
      markLiteralDollarsInHtml(`${math}<span style="color: #e03131">$5</span>`)
    ).toBe(`${math}<span style="color: #e03131">${MARK}5</span>`);
  });
});

describe("입력 중 수식 바꾸기 규칙", () => {
  const typed = (text: string) => text.match(TYPED_INLINE_MATH)?.[2] ?? null;

  test("닫는 달러를 치면 수식으로 본다", () => {
    expect(typed("넓이 $x^2$")).toBe("x^2");
    expect(typed("$a + b$")).toBe("a + b");
  });

  test("금액처럼 닫는 달러 앞이 공백이면 수식이 아니다", () => {
    expect(typed("입장료 $5, 점심 $")).toBeNull();
    expect(typed("$ x$")).toBeNull();
  });

  test("달러 두 개나 역슬래시 뒤 달러는 수식이 아니다", () => {
    expect(typed("$$x$")).toBeNull();
    expect(typed("\\$x$")).toBeNull();
    expect(typed("$$")).toBeNull();
  });
});

describe("입력 중 수식 바꾸기", () => {
  let editor: Editor;
  afterEach(() => editor?.destroy());

  /** 커서 자리에 글자 하나를 친 것처럼 입력 규칙을 거친다. 규칙이 잡지 않으면 글자를 넣는다. */
  const typeChar = (char: string) => {
    const { from, to } = editor.state.selection;
    const handled = editor.view.someProp("handleTextInput", (handle) =>
      handle(editor.view, from, to, char, () => editor.state.tr.insertText(char, from, to))
    );
    if (!handled) editor.view.dispatch(editor.state.tr.insertText(char, from, to));
  };

  const typeText = (text: string) => Array.from(text).forEach(typeChar);

  test("$x^2$를 치면 닫는 달러에서 수식이 된다", () => {
    editor = open("");
    typeText("넓이 $x^2$");
    expect(shape(editor)).toBe("넓이 ⟦x^2⟧");
  });

  test("금액을 치면 글자로 남는다", () => {
    editor = open("");
    typeText("입장료 $5, 점심 $6");
    expect(shape(editor)).toBe("입장료 $5, 점심 $6");
    expect(serializeEditorMarkdown(editor)).toBe("입장료 &#36;5, 점심 &#36;6");
  });

  test("인라인 코드 안에서는 바꾸지 않는다", () => {
    editor = open("`$x`");
    editor.commands.setTextSelection(3);
    typeChar("$");
    expect(shape(editor)).toBe("$x$");
  });
});
