import { Editor } from "@tiptap/core";
import { createMarkdownExtensions } from "./createMarkdownExtensions";
import { NBSP, protectSpaces } from "./protectSpaces";

jest.mock("./canvas/CanvasCodeEditor", () => ({
  __esModule: true,
  default: () => null,
}));

type Json = Record<string, unknown>;

const text = (value: string, marks?: Json[]): Json =>
  marks ? { type: "text", text: value, marks } : { type: "text", text: value };

const protectedText = (content: Json[]): string => {
  const editor = new Editor({
    extensions: createMarkdownExtensions({ editable: true }),
    content: { type: "doc", content },
  });
  try {
    return protectSpaces(editor.state.doc).textBetween(
      0,
      editor.state.doc.content.size,
      "¶",
      (leaf) => (leaf.type.name === "hardBreak" ? "↵" : "◻")
    );
  } finally {
    editor.destroy();
  }
};

const p = (...content: Json[]): Json => ({ type: "paragraph", content });
const br: Json = { type: "hardBreak" };
const N = NBSP;

describe("protectSpaces", () => {
  test("한 칸 공백은 그대로 둔다", () => {
    expect(protectedText([p(text("가 나 다"))])).toBe("가 나 다");
  });

  test("연속 공백은 첫 칸만 남긴다", () => {
    expect(protectedText([p(text("가   나"))])).toBe(`가 ${N}${N}나`);
  });

  test("문단 앞뒤 공백을 지킨다", () => {
    expect(protectedText([p(text("  가 나  "))])).toBe(`${N}${N}가 나${N}${N}`);
  });

  test("강제 줄바꿈 앞뒤 공백을 지킨다", () => {
    expect(protectedText([p(text("가 "), br, text(" 나"))])).toBe(`가${N}↵${N}나`);
  });

  test("서식 경계를 넘는 연속 공백을 지킨다", () => {
    expect(
      protectedText([p(text("가 "), text(" 나", [{ type: "bold" }]))])
    ).toBe(`가 ${N}나`);
  });

  test("공백만 있는 문단을 지킨다", () => {
    expect(protectedText([p(text("   "))])).toBe(`${N}${N}${N}`);
  });

  test("병합 토큰 안은 바꾸지 않는다", () => {
    expect(protectedText([p(text("가  {{#sheet  명단}}  나"))])).toBe(
      `가 ${N}{{#sheet  명단}} ${N}나`
    );
  });

  test("인라인 코드와 코드 블록은 바꾸지 않는다", () => {
    expect(
      protectedText([
        p(text("a  b", [{ type: "code" }])),
        { type: "codeBlock", content: [text("  x  y  ")] },
      ])
    ).toBe("a  b¶  x  y  ");
  });

  test("표 칸과 목록 항목 안도 지킨다", () => {
    const cell = { type: "tableCell", content: [p(text(" 가  나"))] };
    const table = {
      type: "table",
      content: [{ type: "tableRow", content: [cell] }],
    };
    const list = {
      type: "bulletList",
      content: [{ type: "listItem", content: [p(text("  띄움"))] }],
    };
    expect(protectedText([table, list])).toBe(`${N}가 ${N}나¶${N}${N}띄움`);
  });

  test("바꿀 것이 없으면 같은 문서를 돌려준다", () => {
    const editor = new Editor({
      extensions: createMarkdownExtensions({ editable: true }),
      content: { type: "doc", content: [p(text("가 나"))] },
    });
    try {
      expect(protectSpaces(editor.state.doc)).toBe(editor.state.doc);
    } finally {
      editor.destroy();
    }
  });
});
