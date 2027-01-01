import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import RichTextField from "./RichTextField";
import { runRichTextCommand } from "./richTextCommands";
import { richTextLines } from "./richTextHtml";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

type View = { container: HTMLDivElement; rerender: (ui: ReactElement) => void; unmount: () => void };

const render = (ui: ReactElement): View => {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root: Root = createRoot(container);
  act(() => root.render(ui));
  return {
    container,
    rerender: (next) => act(() => root.render(next)),
    unmount: () => {
      act(() => root.unmount());
      container.remove();
    },
  };
};

const field = (container: HTMLElement) =>
  container.querySelector('[contenteditable="true"]') as HTMLElement & {
    editor?: any;
  };

/** TipTap이 편집 요소에 달아 두는 편집기 */
const editorOf = (container: HTMLElement) => (field(container) as any).editor;

describe("RichTextField", () => {
  let view: View;
  const onChange = jest.fn();
  const onBlur = jest.fn();

  beforeEach(() => {
    onChange.mockReset();
    onBlur.mockReset();
  });
  afterEach(() => view?.unmount());

  const mount = (html: string, extra: Partial<Parameters<typeof RichTextField>[0]> = {}) => {
    view = render(
      <RichTextField
        html={html}
        editable
        externalRevision={0}
        onChange={onChange}
        onBlur={onBlur}
        {...extra}
      />
    );
  };

  test("담을 수 있는 값은 새 입력기로 열고, 여는 것만으로는 값을 내보내지 않는다", () => {
    mount("가<div>나</div>");
    expect(field(view.container).classList.contains("ProseMirror")).toBe(true);
    expect(field(view.container).hasAttribute("data-legacy-rich-text")).toBe(false);
    expect(onChange).not.toHaveBeenCalled();
  });

  test("연 값의 줄이 그대로 보인다", () => {
    mount("첫 줄<div>둘째 줄</div><div><br></div><div>넷째 줄</div>");
    const paragraphs = Array.from(field(view.container).querySelectorAll("p")).map(
      (p) => p.textContent
    );
    expect(paragraphs).toEqual(["첫 줄", "둘째 줄", "", "넷째 줄"]);
  });

  test("담지 못하는 값은 예전 방식으로 열고 내용을 그대로 둔다", () => {
    mount('사진 <img src="https://example.com/a.png" alt="사진">');
    const el = field(view.container);
    expect(el.hasAttribute("data-legacy-rich-text")).toBe(true);
    expect(el.querySelector("img")).not.toBeNull();
    expect(onChange).not.toHaveBeenCalled();
  });

  test("글을 쓰면 줄을 br로 이은 값을 내보낸다", () => {
    mount("가<div>나</div>");
    act(() => {
      editorOf(view.container).commands.insertContentAt(2, "다");
    });
    expect(onChange).toHaveBeenLastCalledWith("가다<br>나");
    expect(richTextLines(onChange.mock.calls[0][0])).toEqual(["가다", "나"]);
  });

  test("여러 줄 글자를 붙이면 가운데 빈 줄도 남는다", () => {
    mount("가");
    act(() => {
      const editor = editorOf(view.container);
      editor.commands.setTextSelection(2);
      editor.view.pasteText("나\r\n\r\n다\n라\n", new Event("paste"));
    });
    expect(onChange).toHaveBeenLastCalledWith("가나<br><br>다<br>라");
  });

  test("한 줄 글자를 붙이면 줄이 늘지 않고 그 자리의 서식을 따른다", () => {
    mount("<strong>가나</strong>");
    act(() => {
      const editor = editorOf(view.container);
      editor.commands.setTextSelection(2);
      editor.view.pasteText("다", new Event("paste"));
    });
    expect(onChange).toHaveBeenLastCalledWith("<strong>가다나</strong>");
  });

  test("서식 단추 명령이 지금 쓰는 칸에 간다", () => {
    mount("굵게");
    const editor = editorOf(view.container);
    act(() => {
      editor.commands.focus();
      editor.commands.selectAll();
    });
    act(() => runRichTextCommand("bold"));
    expect(onChange).toHaveBeenLastCalledWith("<strong>굵게</strong>");
    act(() => runRichTextCommand("underline"));
    expect(onChange.mock.calls[onChange.mock.calls.length - 1][0]).toContain("<u>");
  });

  test("색·크기를 준 글자가 고친 뒤에도 남는다", () => {
    mount('<span style="color: #e03131; font-size: 20px">빨강</span>');
    act(() => {
      editorOf(view.container).commands.insertContentAt(1, "새 ");
    });
    const html = onChange.mock.calls[0][0] as string;
    // 색 표기는 브라우저를 거치며 rgb()로 바뀔 수 있다. 같은 색이면 된다.
    expect(html).toMatch(/#e03131|rgb\(224, 49, 49\)/);
    expect(html).toContain("20px");
    expect(richTextLines(html)).toEqual(["새 빨강"]);
  });

  test("바깥에서 값이 바뀌면 따라간다(실행 취소·불러오기)", () => {
    mount("가");
    view.rerender(
      <RichTextField
        html="나<br>다"
        editable
        externalRevision={1}
        onChange={onChange}
        onBlur={onBlur}
      />
    );
    // br로 나눈 두 줄은 한 문단 안의 줄바꿈으로 보인다.
    expect(field(view.container).textContent).toBe("나다");
    expect(
      field(view.container).querySelectorAll("br:not(.ProseMirror-trailingBreak)")
    ).toHaveLength(1);
    expect(onChange).not.toHaveBeenCalled();
  });

  test("바깥에서 담지 못하는 값으로 바뀌면 예전 방식으로 바꿔 연다", () => {
    mount("가");
    view.rerender(
      <RichTextField
        html="<ul><li>항목</li></ul>"
        editable
        externalRevision={1}
        onChange={onChange}
        onBlur={onBlur}
      />
    );
    expect(field(view.container).hasAttribute("data-legacy-rich-text")).toBe(true);
    expect(field(view.container).querySelector("li")?.textContent).toBe("항목");
  });

  test("보기 모드에서는 고칠 수 없다", () => {
    mount("가", { editable: false });
    expect(view.container.querySelector('[contenteditable="true"]')).toBeNull();
    expect(view.container.textContent).toBe("가");
  });

  test("칸 클래스가 편집 요소에 붙는다(칸 이동이 이 요소를 찾는다)", () => {
    mount("가", { className: "cell" });
    expect(field(view.container).classList.contains("cell")).toBe(true);
  });
});
