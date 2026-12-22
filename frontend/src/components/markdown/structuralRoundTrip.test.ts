/**
 * 왕복 계약: 편집기가 만들 수 있는 문서는 저장했다 다시 열어도 같은 문서다.
 *
 * 견본(__fixtures__/structuralCases.ts)마다 「문서 → 저장 문자열 → 다시 연 문서」를 돌려
 * 처음 문서와 견준다. roundTrip.test.ts가 옛 글의 글자 단위 차이를 보고한다면,
 * 이 시험은 문서 구조(노드·서식·속성·글자)가 하나라도 달라지면 실패한다.
 *
 * 같다고 보는 범위는 canonicalDoc 하나뿐이다. 예외를 늘리지 말고 직렬화를 고친다.
 */
import { Editor } from "@tiptap/core";
import { createMarkdownExtensions } from "./createMarkdownExtensions";
import { transformSpecialNodes } from "./extensions/youtube";
import { serializeEditorMarkdown } from "./serializeEditorMarkdown";
import {
  knownLosses,
  normalizedCases,
  structuralCases,
} from "./__fixtures__/structuralCases";

// 캔버스 코드 편집기(CodeMirror ESM)는 시험 환경에서 불러오지 못하므로 비운다.
jest.mock("./canvas/CanvasCodeEditor", () => ({
  __esModule: true,
  default: () => null,
}));

type Json = Record<string, unknown>;

const NBSP = /\u00a0/g;

/**
 * 견줄 때만 쓰는 표준 모양.
 * - 줄바꿈 없는 공백(U+00A0)은 보통 공백과 같게 본다. 연속 공백은 저장할 때 이 글자로 바뀌고 화면은 같다.
 * - 열쇠 순서는 뜻이 없으므로 정렬한다.
 */
const canonicalDoc = (node: unknown): unknown => {
  if (Array.isArray(node)) return node.map(canonicalDoc);
  if (node && typeof node === "object") {
    const out: Json = {};
    Object.keys(node as Json)
      .sort()
      .forEach((key) => {
        const value = (node as Json)[key];
        out[key] =
          key === "text" && typeof value === "string"
            ? value.replace(NBSP, " ")
            : canonicalDoc(value);
      });
    return out;
  }
  return node;
};

const extensions = () => createMarkdownExtensions({ editable: true });

const saveAndReopen = (content: Json[]) => {
  const first = new Editor({
    extensions: extensions(),
    content: { type: "doc", content },
  });
  const before = first.getJSON();
  const markdown = serializeEditorMarkdown(first);
  first.destroy();

  const second = new Editor({ extensions: extensions(), content: markdown });
  transformSpecialNodes(second);
  const after = second.getJSON();
  const again = serializeEditorMarkdown(second);
  second.destroy();
  return { before, after, markdown, again };
};

const docOf = (content: Json[]) => {
  const editor = new Editor({
    extensions: extensions(),
    content: { type: "doc", content },
  });
  const json = editor.getJSON();
  editor.destroy();
  return json;
};

describe("문서 구조 왕복", () => {
  test.each(structuralCases.map((c) => [c.name, c] as const))(
    "%s",
    (_name, { content }) => {
      const { before, after, markdown, again } = saveAndReopen(content);
      expect({ markdown, doc: canonicalDoc(after) }).toEqual({
        markdown,
        doc: canonicalDoc(before),
      });
      // 다시 저장해도 글자가 달라지지 않는다(열 때마다 조금씩 바뀌지 않는다).
      expect(again).toBe(markdown);
    }
  );
});

describe("정해진 모양으로 바뀌는 것", () => {
  test.each(normalizedCases.map((c) => [c.name, c] as const))(
    "%s",
    (_name, { content, expected }) => {
      const { after } = saveAndReopen(content);
      expect(canonicalDoc(after)).toEqual(canonicalDoc(docOf(expected)));
      // 바뀐 모양은 더 바뀌지 않는다.
      const settled = saveAndReopen(expected);
      expect(canonicalDoc(settled.after)).toEqual(canonicalDoc(settled.before));
      expect(settled.again).toBe(settled.markdown);
    }
  );
});

describe("아직 고치지 못한 손실", () => {
  test.each(knownLosses.map((c) => [c.name, c] as const))(
    "%s (고치면 knownLosses에서 지운다)",
    (_name, { content }) => {
      const { before, after } = saveAndReopen(content);
      expect(canonicalDoc(after)).not.toEqual(canonicalDoc(before));
    }
  );

  test("손실 목록은 줄이기만 한다", () => {
    expect(knownLosses.length).toBeLessThanOrEqual(1);
  });
});
