import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Editor } from "@tiptap/react";
import { createMarkdownExtensions } from "./createMarkdownExtensions";
import { getFindState } from "./extensions/findReplace";
import RibbonFor from "./testing/RibbonFor";
import FindPanel from "./FindPanel";
import PasteChip, { PASTE_CHIP_TIMEOUT_MS } from "./PasteChip";
import { getPasteRange } from "./extensions/pasteOptions";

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

describe("DocumentBar", () => {
  let editor: Editor;
  let view: View;

  afterEach(() => {
    view?.unmount();
    editor?.destroy();
  });

  const mount = (content: string) => {
    editor = open(content);
    view = render(
      <RibbonFor
        editor={editor}
        title="현장체험학습 계획"
        fullscreen={false}
        onToggleFullscreen={() => {}}
      />
    );
  };

  const tab = (name: string) => click(Array.from(view.container.querySelectorAll<HTMLButtonElement>('[role="tab"]')).find((el) => el.textContent === name)!);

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
    tab("보기");
    expect(button(view.container, "개요")?.disabled).toBe(true);
  });

  test("개요에서 제목을 누르면 그 제목으로 커서가 간다", () => {
    mount("# 계획\n\n본문\n\n## 일정\n\n내용");
    tab("보기");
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
    tab("보기");
    click(button(view.container, "개요"));
    expect(view.container.querySelector('nav[aria-label="개요"]')).not.toBeNull();
    act(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    expect(view.container.querySelector('nav[aria-label="개요"]')).toBeNull();
  });

  test("찾기 단추는 찾기 창을 연다", () => {
    mount("점심");
    click(view.container.querySelector('[title="찾기"]') as HTMLButtonElement);
    expect(getFindState(editor).open).toBe(true);
  });

  test("전체 화면 단추는 상태에 따라 이름이 바뀌고 누르면 알린다", () => {
    editor = open("본문");
    const onToggle = jest.fn();
    view = render(
      <RibbonFor editor={editor} fullscreen={false} onToggleFullscreen={onToggle} />
    );
    click(button(view.container, "전체 화면"));
    expect(onToggle).toHaveBeenCalledTimes(1);
    view.unmount();
    view = render(
      <RibbonFor editor={editor} fullscreen onToggleFullscreen={onToggle} />
    );
    expect(button(view.container, "나가기")).toBeTruthy();
  });

  test("마크다운 창으로 편집 중이면 글자를 고치는 도구가 없다", () => {
    editor = open("# 제목\n\n본문");
    view = render(
      <RibbonFor
        editor={editor}
        fullscreen
        onToggleFullscreen={() => {}}
        sourceMode
      />
    );
    expect(
      Array.from(view.container.querySelectorAll('[role="tab"]')).map((el) => el.textContent)
    ).toEqual(["보기"]);
  });

  test("인쇄 단추는 편집 흔적을 걷은 본문 사본을 인쇄한다", () => {
    const print = jest.spyOn(window, "print").mockImplementation(() => {});
    const raf = jest
      .spyOn(window, "requestAnimationFrame")
      .mockImplementation((cb) => {
        cb(0);
        return 0;
      });
    jest.useFakeTimers();
    try {
      mount("점심 도시락");
      tab("파일");
      act(() => {
        editor.commands.setFindQuery("점심");
      });
      click(button(view.container, "인쇄"));
      act(() => {
        jest.advanceTimersByTime(400);
      });
      const root = document.body.querySelector("[data-print-root]");
      expect(root?.textContent).toBe("점심 도시락");
      expect(root?.querySelector("[contenteditable]")).toBeNull();
      expect(root?.querySelector(".altsis-find-match")).toBeNull();
      expect(print).toHaveBeenCalledTimes(1);
      // 인쇄가 끝나면 사본을 치운다.
      act(() => {
        window.dispatchEvent(new Event("afterprint"));
      });
      expect(document.body.querySelector("[data-print-root]")).toBeNull();
      expect(editor.view.dom.getAttribute("contenteditable")).toBe("true");
    } finally {
      jest.useRealTimers();
      print.mockRestore();
      raf.mockRestore();
    }
  });
});

describe("PasteChip", () => {
  let editor: Editor;
  let view: View;

  afterEach(() => {
    view?.unmount();
    editor?.destroy();
  });

  const pasteRed = () =>
    act(() => {
      editor
        .chain()
        .setTextSelection(3)
        .command(({ tr }) => {
          tr.setMeta("paste", true).setMeta("uiEvent", "paste");
          return true;
        })
        .insertContent([
          {
            type: "text",
            text: "빨강",
            marks: [{ type: "textStyle", attrs: { color: "#e03131" } }],
          },
        ])
        .run();
    });

  const mount = () => {
    editor = open("앞 뒤");
    view = render(<PasteChip editor={editor} />);
  };

  const names = () =>
    Array.from(view.container.querySelectorAll("button")).map(
      (el) => el.textContent
    );

  test("서식 든 글을 붙이기 전에는 없고, 붙이면 세 가지를 보인다", () => {
    mount();
    expect(names()).toEqual([]);
    pasteRed();
    expect(names()).toEqual(["서식 유지", "문서에 맞춤", "글자만"]);
  });

  test("글자만을 누르면 서식을 걷고 칩이 사라진다", () => {
    mount();
    pasteRed();
    click(button(view.container, "글자만"));
    expect(JSON.stringify(editor.getJSON())).not.toContain("textStyle");
    expect(editor.state.doc.textContent).toBe("앞 빨강뒤");
    expect(names()).toEqual([]);
  });

  test("문서에 맞춤을 누르면 색을 걷는다", () => {
    mount();
    pasteRed();
    click(button(view.container, "문서에 맞춤"));
    expect(JSON.stringify(editor.getJSON())).not.toContain("#e03131");
    expect(names()).toEqual([]);
  });

  test("서식 유지를 누르면 그대로 두고 칩만 닫는다", () => {
    mount();
    pasteRed();
    click(button(view.container, "서식 유지"));
    expect(JSON.stringify(editor.getJSON())).toContain("#e03131");
    expect(names()).toEqual([]);
  });

  test("이어서 글을 쓰면 칩이 사라진다", () => {
    mount();
    pasteRed();
    act(() => {
      editor.commands.insertContent("x");
    });
    expect(names()).toEqual([]);
  });

  test("고르지 않고 두면 닫힌다", () => {
    jest.useFakeTimers();
    try {
      mount();
      pasteRed();
      act(() => {
        jest.advanceTimersByTime(PASTE_CHIP_TIMEOUT_MS + 10);
      });
      expect(getPasteRange(editor)).toBeNull();
      expect(JSON.stringify(editor.getJSON())).toContain("#e03131");
    } finally {
      jest.useRealTimers();
    }
  });
});
