import { fireEvent, render, screen } from "@testing-library/react";
import { Editor } from "@tiptap/react";
import { createMarkdownExtensions } from "./createMarkdownExtensions";
import EditorFooter from "./EditorFooter";
import { PAGE_VIEW_ATTR, PAGE_VIEW_STORAGE_KEY } from "./hooks/usePageView";
import { PAGE, PAGE_CONTENT_HEIGHT_MM, printPageCss } from "./pageLayout";
import { printEditorContent } from "./printEditorContent";
import { serializeEditorMarkdown } from "./serializeEditorMarkdown";

jest.mock("./canvas/CanvasCodeEditor", () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock("contexts/alterContext", () => ({ useAlterOptional: () => null }));

const mockPrintArea = jest.fn();
jest.mock("utils/printArea", () => ({
  printArea: (...args: unknown[]) => mockPrintArea(...args),
}));

describe("쪽 보기", () => {
  let editor: Editor;
  let root: HTMLDivElement;

  beforeEach(() => {
    window.localStorage.clear();
    // 실제 화면처럼 편집기 뿌리 요소 안에 편집기를 둔다.
    root = document.createElement("div");
    root.setAttribute("data-editor-root", "");
    const mount = document.createElement("div");
    root.appendChild(mount);
    document.body.appendChild(root);
    editor = new Editor({
      element: mount,
      extensions: createMarkdownExtensions({ editable: true }),
      content: "# 안내\n\n본문",
    });
  });
  afterEach(() => {
    editor.destroy();
    root.remove();
  });

  const footer = () =>
    render(
      <EditorFooter
        editor={editor}
        fullscreen={false}
        onToggleFullscreen={() => {}}
      />
    );

  test("「쪽」을 누르면 편집기에 표시가 붙고, 다시 누르면 떨어진다", () => {
    footer();
    expect(root.hasAttribute(PAGE_VIEW_ATTR)).toBe(false);

    fireEvent.click(screen.getByText("쪽"));
    expect(root.hasAttribute(PAGE_VIEW_ATTR)).toBe(true);
    expect(screen.getByText("쪽").getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(screen.getByText("쪽"));
    expect(root.hasAttribute(PAGE_VIEW_ATTR)).toBe(false);
  });

  test("켠 것을 기억해 다음에 열 때도 쪽 보기다", () => {
    const first = footer();
    fireEvent.click(screen.getByText("쪽"));
    expect(window.localStorage.getItem(PAGE_VIEW_STORAGE_KEY)).toBe("1");
    first.unmount();
    expect(root.hasAttribute(PAGE_VIEW_ATTR)).toBe(false);

    footer();
    expect(root.hasAttribute(PAGE_VIEW_ATTR)).toBe(true);
  });

  test("문서와 저장 문자열은 바뀌지 않는다", () => {
    const before = serializeEditorMarkdown(editor);
    footer();
    fireEvent.click(screen.getByText("쪽"));
    expect(serializeEditorMarkdown(editor)).toBe(before);
  });

  test("마크다운 창에서는 단추가 없다", () => {
    render(
      <EditorFooter
        editor={editor}
        fullscreen={false}
        onToggleFullscreen={() => {}}
        sourceMode
      />
    );
    expect(screen.queryByText("쪽")).toBeNull();
  });
});

describe("인쇄할 때의 종이 규칙", () => {
  beforeEach(() => mockPrintArea.mockReset());

  test("여백은 쪽 보기와 같고, 첫 쪽에는 쪽 번호를 두지 않는다", () => {
    const css = printPageCss();
    expect(css).toContain(
      `margin: ${PAGE.marginTopMm}mm ${PAGE.marginSideMm}mm`
    );
    expect(css).toContain("counter(page)");
    expect(css).toContain("@page :first { @bottom-center { content: none; } }");
    expect(PAGE_CONTENT_HEIGHT_MM).toBe(257);
  });

  test("인쇄하는 동안만 종이 규칙을 넣고, 끝나면 걷는다", () => {
    const source = document.createElement("div");
    source.innerHTML = "<p>본문</p>";
    printEditorContent(source, {
      frameClass: "frame",
      surfaceClass: "surface",
    });

    const rule = document.head.querySelector("style[data-editor-print]");
    expect(rule?.textContent).toBe(printPageCss());
    expect(document.body.querySelector(".frame")).not.toBeNull();

    const [, options] = mockPrintArea.mock.calls[0];
    options.onComplete();
    expect(document.head.querySelector("style[data-editor-print]")).toBeNull();
    expect(document.body.querySelector(".frame")).toBeNull();
  });
});
