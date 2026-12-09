import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { HtmlEmbed } from "../extensions/htmlEmbed";
import { CANVAS_EDITING_MIN_HEIGHT, CANVAS_ERROR_MESSAGE, CANVAS_HTML_STARTER } from "./canvasModel";

// CodeMirror는 ESM 전용이라 jest(CRA)에서 불러올 수 없다. 이 테스트는 노드 뷰 동작을
// 보는 것이므로 같은 props를 받는 textarea로 바꾼다.
jest.mock("./CanvasCodeEditor", () => ({
  __esModule: true,
  default: ({
    value,
    onChange,
    ariaLabel,
  }: {
    value: string;
    onChange: (v: string) => void;
    ariaLabel: string;
  }) => (
    <textarea aria-label={ariaLabel} value={value} onChange={(e) => onChange(e.target.value)} />
  ),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// jsdom에는 레이아웃이 없어 ProseMirror가 선택 영역을 화면에 맞출 때 쓰는 함수가 없다.
const emptyRects = () => Object.assign([], { item: () => null }) as unknown as DOMRectList;
const zeroRect = () => ({ top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 }) as DOMRect;
for (const proto of [Element.prototype, Range.prototype] as Array<{
  getClientRects?: () => DOMRectList;
  getBoundingClientRect?: () => DOMRect;
}>) {
  proto.getClientRects ??= emptyRects;
  proto.getBoundingClientRect ??= zeroRect;
}

const HTML = (body: string) =>
  `<!DOCTYPE html>\n<html>\n<head><title>테스트</title></head>\n<body>${body}</body>\n</html>`;

type Mounted = { editor: Editor; container: HTMLDivElement; unmount: () => void };

let current: Mounted | null = null;

async function mount({
  editable = true,
  height = 300,
  editing = false,
  html = HTML("<p>처음</p>"),
}: { editable?: boolean; height?: number; editing?: boolean; html?: string } = {}): Promise<Mounted> {
  const container = document.createElement("div");
  document.body.appendChild(container);
  let editor: Editor | null = null;
  const App = () => {
    const ed = useEditor({
      extensions: [StarterKit, HtmlEmbed],
      content: "<p>앞</p>",
      editable,
      immediatelyRender: true,
    });
    editor = ed;
    return <EditorContent editor={ed} />;
  };
  const root: Root = createRoot(container);
  // root.render는 React의 것이라 Testing Library 규칙(no-unnecessary-act)이 잘못 잡는다.
  // eslint-disable-next-line testing-library/no-unnecessary-act
  await act(async () => {
    root.render(<App />);
  });
  const ed = editor as unknown as Editor;
  await act(async () => {
    ed.setEditable(true);
    ed.commands.setTextSelection(ed.state.doc.content.size);
    // 처음 넣는 것은 실행 취소 기록에서 뺀다. 테스트 동작과 500ms 안에 일어나
    // 한 단계로 묶이면 ⌘Z가 삽입까지 되돌려 버린다.
    ed.chain()
      .setMeta("addToHistory", false)
      .setHtmlEmbed({ embedType: "code", html, height, editing })
      .run();
    ed.setEditable(editable);
  });
  current = {
    editor: ed,
    container,
    unmount: () => {
      act(() => root.unmount());
      container.remove();
    },
  };
  return current;
}

afterEach(() => {
  current?.unmount();
  current = null;
  jest.useRealTimers();
});

const embeds = (editor: Editor) => {
  const found: Record<string, unknown>[] = [];
  editor.state.doc.descendants((n) => {
    if (n.type.name === "htmlEmbed") found.push(n.attrs);
  });
  return found;
};

const button = (label: string) => {
  const el = document.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
  if (!el) throw new Error(`버튼 없음: ${label}`);
  return el;
};

const click = async (el: Element) => {
  await act(async () => {
    (el as HTMLElement).click();
  });
};

const typeCode = async (value: string) => {
  const ta = document.querySelector<HTMLTextAreaElement>('textarea[aria-label="HTML 코드"]');
  if (!ta) throw new Error("코드 입력칸 없음");
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(ta, value);
    ta.dispatchEvent(new Event("input", { bubbles: true }));
  });
};

describe("CanvasEmbedView", () => {
  test("읽기 전용이면 제목과 전체화면 버튼만 보인다", async () => {
    await mount({ editable: false });
    const labels = Array.from(document.querySelectorAll(".embed-toolbar button")).map((b) =>
      b.getAttribute("aria-label")
    );
    expect(labels).toEqual(["전체화면"]);
    expect(document.querySelector(".embed-toolbar-title")?.textContent).toBe("테스트");
    expect(document.querySelector(".embed-resize-handle")).toBeNull();
  });

  test("⋯ 메뉴에서 삭제하면 노드가 사라지고, 실행 취소로 되돌아온다", async () => {
    const { editor } = await mount();
    await click(button("캔버스 옵션"));
    await click(button("캔버스 삭제"));
    expect(embeds(editor)).toHaveLength(0);
    expect(document.querySelector(".embed-frame")).toBeNull();

    await act(async () => {
      editor.commands.undo();
    });
    expect(embeds(editor)).toHaveLength(1);
    expect(document.querySelector(".embed-frame")).not.toBeNull();
  });

  test("아래에 복제하면 같은 캔버스가 하나 더 생긴다", async () => {
    const { editor } = await mount();
    await click(button("캔버스 옵션"));
    const cloneBtn = Array.from(document.querySelectorAll(".embed-menu-item")).find(
      (el) => el.textContent === "아래에 복제"
    );
    await click(cloneBtn!);
    const all = embeds(editor);
    expect(all).toHaveLength(2);
    expect(all[1].html).toBe(all[0].html);
  });

  test("높이 프리셋을 누르면 노드 높이가 바뀐다", async () => {
    const { editor } = await mount({ height: 300 });
    await click(button("캔버스 옵션"));
    await click(document.querySelector('button[title="높이 700px"]')!);
    expect(embeds(editor)[0].height).toBe(700);
  });

  test("편집 중에는 본문 높이가 최소 높이로 넓혀지고, 편집을 닫으면 원래 높이로 돌아온다", async () => {
    await mount({ height: 300 });
    const frame = () => document.querySelector<HTMLElement>(".embed-frame")!;
    expect(frame().style.getPropertyValue("--embed-body-height")).toBe("300px");

    await click(button("에디터 켜기"));
    expect(frame().classList.contains("embed-frame-editing")).toBe(true);
    expect(frame().style.getPropertyValue("--embed-body-height")).toBe(
      `${CANVAS_EDITING_MIN_HEIGHT}px`
    );

    await click(button("에디터 끄기"));
    expect(frame().style.getPropertyValue("--embed-body-height")).toBe("300px");
  });

  test("입력 직후(반영 대기 중) 편집을 닫아도 마지막 입력이 문서에 남는다", async () => {
    jest.useFakeTimers();
    const { editor } = await mount();
    await click(button("에디터 켜기"));
    await typeCode(HTML("<p>바뀐 내용</p>"));
    // 400ms 반영 타이머가 돌기 전에 닫는다
    await click(button("에디터 끄기"));
    const [attrs] = embeds(editor);
    expect(attrs.html).toContain("바뀐 내용");
    expect(attrs.editing).toBe(false);
  });

  test("자동 실행을 끄면 바뀐 코드는 ▶를 눌러야 미리보기에 반영된다", async () => {
    jest.useFakeTimers();
    await mount();
    await click(button("캔버스 옵션"));
    const auto = document.querySelector<HTMLInputElement>('.embed-menu input[type="checkbox"]')!;
    await click(auto);
    expect(auto.checked).toBe(false);
    await click(button("에디터 켜기"));

    await typeCode(HTML("<p>새 코드</p>"));
    await act(async () => {
      jest.advanceTimersByTime(500);
    });
    const iframe = () => document.querySelector<HTMLIFrameElement>(".embed-canvas-iframe")!;
    expect(iframe().getAttribute("srcdoc")).not.toContain("새 코드");
    const runBtn = button("바뀐 코드 실행 (자동 실행 꺼짐)");
    expect(runBtn.classList.contains("has-pending")).toBe(true);

    await click(runBtn);
    expect(iframe().getAttribute("srcdoc")).toContain("새 코드");
    expect(button("다시 실행").classList.contains("has-pending")).toBe(false);
  });

  test("오류 보고 스크립트는 미리보기에만 넣고 문서 값에는 넣지 않는다", async () => {
    const { editor } = await mount();
    const srcdoc = document.querySelector(".embed-canvas-iframe")!.getAttribute("srcdoc")!;
    expect(srcdoc).toContain("altsis-canvas-error");
    expect(String(embeds(editor)[0].html)).not.toContain("altsis-canvas-error");
  });

  test("콘솔: 미리보기 출력이 쌓이고, 같은 줄은 묶이며, 오류는 오류 줄에도 뜬다", async () => {
    await mount();
    const iframe = document.querySelector<HTMLIFrameElement>(".embed-canvas-iframe")!;
    const send = async (data: Record<string, unknown>) => {
      await act(async () => {
        window.dispatchEvent(
          new MessageEvent("message", {
            data: { type: CANVAS_ERROR_MESSAGE, ...data },
            source: iframe.contentWindow,
          })
        );
      });
    };
    // 다른 창에서 온 메시지는 무시한다
    await act(async () => {
      window.dispatchEvent(
        new MessageEvent("message", {
          data: { type: CANVAS_ERROR_MESSAGE, kind: "console", level: "log", message: "가짜" },
        })
      );
    });

    await send({ kind: "console", level: "log", message: "점수 3" });
    await send({ kind: "console", level: "log", message: "점수 3" });
    await send({ kind: "console", level: "warn", message: "조심" });
    expect(document.querySelector(".embed-error-bar")).toBeNull();
    expect(document.querySelector(".embed-toolbar-badge")?.textContent).toBe("3");

    await send({ kind: "error", level: "error", message: "x is not defined", line: 8 });
    expect(document.querySelector(".embed-error-text")?.textContent).toContain(
      "x is not defined · 8번째 줄"
    );

    const moreBtn = Array.from(document.querySelectorAll(".embed-error-more")).find(
      (el) => el.textContent === "콘솔에서 보기"
    );
    await click(moreBtn!);
    const rows = Array.from(document.querySelectorAll(".embed-console-row")).map((row) => ({
      level: row.className.replace("embed-console-row is-", ""),
      text: row.querySelector(".embed-console-text")?.textContent,
      count: row.querySelector(".embed-console-count")?.textContent ?? "1",
    }));
    expect(rows).toEqual([
      { level: "log", text: "점수 3", count: "2" },
      { level: "warn", text: "조심", count: "1" },
      { level: "error", text: "x is not defined · 8번째 줄", count: "1" },
    ]);

    const clearBtn = Array.from(document.querySelectorAll(".embed-console-btn")).find(
      (el) => el.textContent === "지우기"
    );
    await click(clearBtn!);
    expect(document.querySelectorAll(".embed-console-row")).toHaveLength(0);
    expect(document.querySelector(".embed-toolbar-badge")).toBeNull();
  });

  test("다시 로드된 미리보기에 마지막 스크롤 위치를 돌려준다", async () => {
    await mount();
    const iframe = document.querySelector<HTMLIFrameElement>(".embed-canvas-iframe")!;
    const frameWindow = iframe.contentWindow!;
    const reply = jest.spyOn(frameWindow, "postMessage").mockImplementation(() => {});
    const send = async (data: Record<string, unknown>) => {
      await act(async () => {
        window.dispatchEvent(
          new MessageEvent("message", {
            data: { type: CANVAS_ERROR_MESSAGE, ...data },
            source: frameWindow,
          })
        );
      });
    };

    // 아직 스크롤한 적이 없으면 아무것도 보내지 않는다
    await send({ kind: "ready" });
    expect(reply).not.toHaveBeenCalled();

    await send({ kind: "scroll", x: 0, y: 240 });
    await send({ kind: "ready" });
    expect(reply).toHaveBeenCalledWith(
      { type: CANVAS_ERROR_MESSAGE, kind: "restore", x: 0, y: 240 },
      "*"
    );
    // 스크롤 신호는 콘솔 출력 개수에 들어가지 않는다
    expect(document.querySelector(".embed-toolbar-badge")).toBeNull();
  });

  test("새 캔버스는 템플릿을 고를 수 있고, 코드를 고치면 템플릿 줄이 사라진다", async () => {
    jest.useFakeTimers();
    const { editor } = await mount({ html: CANVAS_HTML_STARTER, editing: true });
    const chip = (label: string) =>
      Array.from(document.querySelectorAll('[aria-label="시작 템플릿"] button')).find(
        (el) => el.textContent === label
      ) as HTMLButtonElement | undefined;
    expect(chip("빈 캔버스")?.getAttribute("aria-pressed")).toBe("true");

    await click(chip("퀴즈")!);
    expect(chip("퀴즈")?.getAttribute("aria-pressed")).toBe("true");
    expect(document.querySelector<HTMLInputElement>('input[aria-label="캔버스 제목"]')!.value).toBe(
      "퀴즈"
    );
    await act(async () => {
      jest.advanceTimersByTime(500);
    });
    const [attrs] = embeds(editor);
    expect(attrs.html).toContain("const QUESTIONS");
    expect(attrs.title).toBe("퀴즈");

    // 다른 템플릿으로 바꿔도 된다(아직 손대지 않았으므로)
    await click(chip("타이머")!);
    expect(document.querySelector<HTMLInputElement>('input[aria-label="캔버스 제목"]')!.value).toBe(
      "타이머"
    );

    await typeCode(HTML("<p>내 코드</p>"));
    expect(document.querySelector('[aria-label="시작 템플릿"]')).toBeNull();
  });

  test("이미 내용이 있는 캔버스에는 템플릿 줄을 띄우지 않는다", async () => {
    await mount({ editing: true });
    expect(document.querySelector('[aria-label="시작 템플릿"]')).toBeNull();
  });
});
