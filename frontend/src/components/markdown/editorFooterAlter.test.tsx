import { fireEvent, render, screen } from "@testing-library/react";
import { Editor } from "@tiptap/react";
import { createMarkdownExtensions } from "./createMarkdownExtensions";
import EditorFooter from "./EditorFooter";

jest.mock("./canvas/CanvasCodeEditor", () => ({
  __esModule: true,
  default: () => null,
}));

const mockAlter: { current: { isOpen: boolean; toggle: jest.Mock } | null } = {
  current: null,
};
jest.mock("contexts/alterContext", () => ({
  useAlterOptional: () => mockAlter.current,
}));

describe("전체 화면 아래 줄의 Alter 단추", () => {
  let editor: Editor;

  beforeEach(() => {
    editor = new Editor({
      extensions: createMarkdownExtensions({ editable: true }),
      content: "글",
    });
    mockAlter.current = { isOpen: false, toggle: jest.fn() };
  });
  afterEach(() => editor.destroy());

  const footer = (fullscreen: boolean, sourceMode = false) =>
    render(
      <EditorFooter
        editor={editor}
        fullscreen={fullscreen}
        onToggleFullscreen={() => {}}
        sourceMode={sourceMode}
      />
    );

  test("전체 화면이 아니면 없다(상단 메뉴에 있다)", () => {
    footer(false);
    expect(screen.queryByText("Alter")).toBeNull();
  });

  test("전체 화면에서는 Alter를 열고 닫는다", () => {
    footer(true);
    fireEvent.click(screen.getByText("Alter"));
    expect(mockAlter.current?.toggle).toHaveBeenCalledTimes(1);
  });

  test("열려 있으면 눌린 상태로 보인다", () => {
    mockAlter.current = { isOpen: true, toggle: jest.fn() };
    footer(true);
    expect(screen.getByText("Alter").getAttribute("aria-pressed")).toBe("true");
  });

  test("마크다운 창에서도 전체 화면이면 있다", () => {
    footer(true, true);
    expect(screen.getByText("Alter")).toBeTruthy();
  });

  test("Alter가 없는 화면(로그인 전 등)에서는 없다", () => {
    mockAlter.current = null;
    footer(true);
    expect(screen.queryByText("Alter")).toBeNull();
  });
});
