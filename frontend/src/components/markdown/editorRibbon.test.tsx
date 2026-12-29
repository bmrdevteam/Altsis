import { act, fireEvent, render, screen } from "@testing-library/react";
import { Editor } from "@tiptap/react";
import { createMarkdownExtensions } from "./createMarkdownExtensions";
import { RibbonHostProvider } from "components/editorRibbon/ribbonHost";
import RibbonFor from "./testing/RibbonFor";

jest.mock("./canvas/CanvasCodeEditor", () => ({
  __esModule: true,
  default: () => null,
}));

describe("전체 화면의 「저장」", () => {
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
      <RibbonHostProvider value={{ onSave }}>
        <RibbonFor editor={editor} fullscreen={fullscreen} sourceMode={sourceMode} />
      </RibbonHostProvider>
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

describe("도구 줄의 구성", () => {
  let editor: Editor;
  const make = (content: string) => (editor = new Editor({ extensions: createMarkdownExtensions({ editable: true }), content }));
  afterEach(() => editor.destroy());

  const tabs = () => screen.getAllByRole("tab").map((el) => el.textContent);
  const tools = () => Array.from(screen.getByRole("toolbar").querySelectorAll("button")).map((el) => el.textContent?.trim() || el.title);
  const open = (name: string) => fireEvent.click(screen.getByRole("tab", { name }));

  test("탭마다 할 일이 나뉜다", () => {
    make("# 안내\n\n글");
    render(<RibbonFor editor={editor} fullscreen={false} pageViewDefault />);
    expect(tabs()).toEqual(["홈", "삽입", "보기", "파일"]);
    open("삽입");
    expect(tools()).toEqual(["표", "이미지", "링크", "YouTube", "수식", "캔버스", "인용", "가로줄", "쪽 나누기", "목차", "각주", "코드"]);
    open("보기");
    expect(tools()).toEqual(["쪽", "개요", "마크다운", "단축 문법", "전체 화면"]);
    open("파일");
    expect(tools()).toEqual(["인쇄", "Word", "용지"]);
  });

  test("편집기를 둔 화면이 더한 도구가 「디자인」과 「파일」에 보인다", () => {
    make("글");
    render(
      <RibbonHostProvider value={{ file: <button>파일 불러오기</button>, design: <button>스타일</button> }}>
        <RibbonFor editor={editor} fullscreen={false} />
      </RibbonHostProvider>
    );
    expect(tabs()).toEqual(["홈", "삽입", "디자인", "보기", "파일"]);
    open("파일");
    expect(tools()).toEqual(["파일 불러오기", "인쇄", "Word", "용지"]);
  });

  test("표 안에 커서가 가면 「표」가 열리고, 나오면 돌아온다", () => {
    make("글\n\n| 가 | 나 |\n| --- | --- |\n| 1 | 2 |");
    render(<RibbonFor editor={editor} fullscreen={false} />);
    expect(tabs()).not.toContain("표");
    act(() => void editor.commands.setTextSelection(editor.state.doc.content.size - 6));
    expect(screen.getByRole("tab", { selected: true })).toHaveTextContent("표");
    expect(screen.getByTitle("표 삭제")).toBeInTheDocument();
    act(() => void editor.commands.setTextSelection(1));
    expect(screen.getByRole("tab", { selected: true })).toHaveTextContent("홈");
  });

  test("표 크기 창을 열면 「삽입」으로 간다(슬래시 명령)", () => {
    make("글");
    render(<RibbonFor editor={editor} fullscreen={false} tableOpen />);
    expect(screen.getByRole("tab", { selected: true })).toHaveTextContent("삽입");
    expect(screen.getByText("크기 선택")).toBeInTheDocument();
  });

  test("전체 화면에서는 맨 위에 제목과 「나가기」가 보이고, 아니면 제목을 되풀이하지 않는다", () => {
    make("글");
    const { rerender } = render(<RibbonFor editor={editor} title="가정 통신문" fullscreen />);
    expect(screen.getByText("가정 통신문")).toBeInTheDocument();
    expect(screen.getByText("나가기")).toBeInTheDocument();
    rerender(<RibbonFor editor={editor} title="가정 통신문" fullscreen={false} />);
    expect(screen.queryByText("가정 통신문")).toBeNull();
  });
});
