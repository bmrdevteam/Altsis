import { fireEvent, render, screen } from "@testing-library/react";
import { Editor } from "@tiptap/react";
import { createMarkdownExtensions } from "./createMarkdownExtensions";
import DocumentBar from "./DocumentBar";

jest.mock("./canvas/CanvasCodeEditor", () => ({
  __esModule: true,
  default: () => null,
}));

describe("문서 줄의 「저장」", () => {
  let editor: Editor;
  beforeEach(() => {
    editor = new Editor({
      extensions: createMarkdownExtensions({ editable: true }),
      content: "글",
    });
  });
  afterEach(() => editor.destroy());

  const footer = (
    fullscreen: boolean,
    onSave?: () => void,
    sourceMode = false
  ) =>
    render(
      <DocumentBar
        editor={editor}
        fullscreen={fullscreen}
        onToggleFullscreen={() => {}}
        onSave={onSave}
        sourceMode={sourceMode}
      />
    );

  test("전체 화면에서 화면의 저장을 부른다", () => {
    const onSave = jest.fn();
    footer(true, onSave);
    fireEvent.click(screen.getByText("저장"));
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  test("전체 화면이 아니면 없다(화면의 저장 단추가 보인다)", () => {
    footer(false, jest.fn());
    expect(screen.queryByText("저장")).toBeNull();
  });

  test("저장할 곳이 없는 화면에서는 없다", () => {
    footer(true);
    expect(screen.queryByText("저장")).toBeNull();
  });

  test("마크다운 창에서도 전체 화면이면 있다", () => {
    footer(true, jest.fn(), true);
    expect(screen.getByText("저장")).toBeTruthy();
  });
});

describe("문서 줄의 구성", () => {
  let editor: Editor;
  beforeEach(() => {
    editor = new Editor({
      extensions: createMarkdownExtensions({ editable: true }),
      content: "# 안내\n\n글",
    });
  });
  afterEach(() => editor.destroy());

  const names = () =>
    screen.getAllByRole("button").map((el) => el.textContent?.trim());

  test("문서에 하는 일이 한 줄에 순서대로 놓인다", () => {
    render(
      <DocumentBar
        editor={editor}
        fullscreen={false}
        onToggleFullscreen={() => {}}
      />
    );
    expect(names()).toEqual([
      "개요",
      "찾기",
      "쪽",
      "인쇄",
      "Word",
      "전체 화면",
    ]);
  });

  test("전체 화면에서는 제목과 「나가기」·「저장」이 보인다", () => {
    render(
      <DocumentBar
        editor={editor}
        title="가정 통신문"
        fullscreen
        onToggleFullscreen={() => {}}
        onSave={() => {}}
      />
    );
    expect(screen.getByText("가정 통신문")).toBeTruthy();
    expect(names().slice(-2)).toEqual(["나가기", "저장"]);
  });

  test("전체 화면이 아니면 제목을 되풀이하지 않는다(화면에 제목 칸이 있다)", () => {
    render(
      <DocumentBar
        editor={editor}
        title="가정 통신문"
        fullscreen={false}
        onToggleFullscreen={() => {}}
      />
    );
    expect(screen.queryByText("가정 통신문")).toBeNull();
  });

  test("Alter 단추는 없다(상단바의 것을 쓴다)", () => {
    render(
      <DocumentBar editor={editor} fullscreen onToggleFullscreen={() => {}} />
    );
    expect(screen.queryByText("Alter")).toBeNull();
  });
});
