import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Editor } from "@tiptap/react";
import { createMarkdownExtensions } from "./createMarkdownExtensions";
import { getFindState } from "./extensions/findReplace";
import EditorFooter from "./EditorFooter";
import FindPanel from "./FindPanel";

jest.mock("./canvas/CanvasCodeEditor", () => ({
  __esModule: true,
  default: () => null,
}));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

type View = { container: HTMLDivElement; unmount: () => void };

const render = (ui: ReactElement): View => {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root: Root = createRoot(container);
  act(() => {
    root.render(ui);
  });
  return {
    container,
    unmount: () => {
      act(() => root.unmount());
      container.remove();
    },
  };
};

const open = (content: string) =>
  new Editor({
    extensions: createMarkdownExtensions({ editable: true }),
    content,
  });

const button = (container: HTMLElement, name: string) =>
  Array.from(container.querySelectorAll("button")).find(
    (el) => el.textContent === name
  ) as HTMLButtonElement | undefined;

const input = (container: HTMLElement, label: string) =>
  container.querySelector(`input[aria-label="${label}"]`) as HTMLInputElement;

/** React가 다루는 입력 칸에 값을 넣는다. */
const type = (el: HTMLInputElement, value: string) => {
  const setter = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value"
  )?.set;
  act(() => {
    setter?.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
};

const press = (el: HTMLElement, key: string, init: KeyboardEventInit = {}) =>
  act(() => {
    el.dispatchEvent(
      new KeyboardEvent("keydown", { key, bubbles: true, ...init })
    );
  });

const click = (el: HTMLElement | undefined) =>
  act(() => {
    el?.click();
  });

describe("FindPanel", () => {
  let editor: Editor;
  let view: View;

  afterEach(() => {
    view?.unmount();
    editor?.destroy();
  });

  const mount = (content: string) => {
    editor = open(content);
    view = render(<FindPanel editor={editor} />);
  };

  test("닫혀 있으면 아무것도 그리지 않는다", () => {
    mount("점심");
    expect(view.container.querySelector('[role="search"]')).toBeNull();
  });

  test("열면 찾는 말 칸으로 가고 결과 수를 보인다", () => {
    mount("점심 점심 점심");
    act(() => {
      editor.commands.openFind();
    });
    expect(document.activeElement).toBe(input(view.container, "찾기"));
    type(input(view.container, "찾기"), "점심");
    expect(view.container.querySelector('[aria-live="polite"]')?.textContent).toBe(
      "1/3"
    );
  });

  test("결과가 없으면 0을 보이고 단추를 끈다", () => {
    mount("점심");
    act(() => {
      editor.commands.openFind();
    });
    type(input(view.container, "찾기"), "저녁");
    expect(view.container.querySelector('[aria-live="polite"]')?.textContent).toBe(
      "0"
    );
    ["이전", "다음", "바꾸기", "모두"].forEach((name) => {
      expect(button(view.container, name)?.disabled).toBe(true);
    });
    expect(button(view.container, "닫기")?.disabled).toBe(false);
  });

  test("Enter는 다음, Shift+Enter는 이전으로 간다", () => {
    mount("점심 점심 점심");
    act(() => {
      editor.commands.openFind();
    });
    const query = input(view.container, "찾기");
    type(query, "점심");
    press(query, "Enter");
    expect(getFindState(editor).index).toBe(1);
    press(query, "Enter", { shiftKey: true });
    expect(getFindState(editor).index).toBe(0);
  });

  test("한글 조합 중의 Enter는 넘어가지 않는다", () => {
    mount("점심 점심");
    act(() => {
      editor.commands.openFind();
    });
    const query = input(view.container, "찾기");
    type(query, "점심");
    press(query, "Enter", { isComposing: true });
    expect(getFindState(editor).index).toBe(0);
  });

  test("바꾸기는 하나, 모두는 전부 바꾼다", () => {
    mount("점심 점심 점심");
    act(() => {
      editor.commands.setTextSelection(1);
      editor.commands.openFind();
    });
    type(input(view.container, "찾기"), "점심");
    type(input(view.container, "바꾸기"), "중식");
    click(button(view.container, "바꾸기"));
    expect(editor.state.doc.textContent).toBe("중식 점심 점심");
    click(button(view.container, "모두"));
    expect(editor.state.doc.textContent).toBe("중식 중식 중식");
  });

  test("Esc와 닫기는 창을 닫고 표시를 지운다", () => {
    mount("점심");
    act(() => {
      editor.commands.openFind();
    });
    type(input(view.container, "찾기"), "점심");
    press(input(view.container, "찾기"), "Escape");
    expect(view.container.querySelector('[role="search"]')).toBeNull();
    expect(getFindState(editor).matches).toEqual([]);
  });

  test("고른 글이 찾는 말 칸에 들어온다", () => {
    mount("점심 도시락");
    act(() => {
      editor.commands.setTextSelection({ from: 4, to: 7 });
      editor.commands.openFind();
    });
    expect(input(view.container, "찾기").value).toBe("도시락");
  });
});

describe("EditorFooter", () => {
  let editor: Editor;
  let view: View;

  afterEach(() => {
    view?.unmount();
    editor?.destroy();
  });

  const mount = (content: string) => {
    editor = open(content);
    view = render(<EditorFooter editor={editor} />);
  };

  test("글자 수를 보이고 문서가 바뀌면 따라간다", () => {
    mount("가나다");
    expect(view.container.textContent).toContain("3자");
    act(() => {
      editor.commands.insertContentAt(1, "라마");
    });
    expect(view.container.textContent).toContain("5자");
  });

  test("천 단위로 끊어 보인다", () => {
    mount("가".repeat(1234));
    expect(view.container.textContent).toContain("1,234자");
  });

  test("제목이 없으면 개요 단추를 끈다", () => {
    mount("본문만");
    expect(button(view.container, "개요")?.disabled).toBe(true);
  });

  test("개요에서 제목을 누르면 그 제목으로 커서가 간다", () => {
    mount("# 계획\n\n본문\n\n## 일정\n\n내용");
    click(button(view.container, "개요"));
    const items = Array.from(
      view.container.querySelectorAll('nav[aria-label="개요"] button')
    ) as HTMLButtonElement[];
    expect(items.map((el) => el.textContent)).toEqual(["계획", "일정"]);
    click(items[1]);
    expect(editor.state.selection.$from.parent.textContent).toBe("일정");
    expect(view.container.querySelector('nav[aria-label="개요"]')).toBeNull();
  });

  test("Esc로 개요를 닫는다", () => {
    mount("# 계획");
    click(button(view.container, "개요"));
    expect(view.container.querySelector('nav[aria-label="개요"]')).not.toBeNull();
    act(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    expect(view.container.querySelector('nav[aria-label="개요"]')).toBeNull();
  });

  test("찾기 단추는 찾기 창을 연다", () => {
    mount("점심");
    click(button(view.container, "찾기"));
    expect(getFindState(editor).open).toBe(true);
  });
});
