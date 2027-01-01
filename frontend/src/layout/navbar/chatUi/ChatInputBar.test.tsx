import { ReactElement, act } from "react";
import { createRoot, Root } from "react-dom/client";
import ChatInputBar from "./ChatInputBar";
import { requestCompose } from "./composeRequest";

// React 18 warns unless the test runtime opts into act().
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const mount = (ui: ReactElement) => {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root: Root = createRoot(container);
  act(() => {
    root.render(ui);
  });
  return {
    rerender(next: ReactElement) {
      act(() => {
        root.render(next);
      });
    },
    unmount() {
      act(() => {
        root.unmount();
      });
      container.remove();
    },
  };
};

const field = () => document.querySelector("textarea");

describe("ChatInputBar focus", () => {
  let view: ReturnType<typeof mount>;

  afterEach(() => {
    view?.unmount();
  });

  test("autoFocus puts the cursor in the message field on mount", () => {
    view = mount(
      <ChatInputBar
        value=""
        onChange={() => {}}
        onSend={() => {}}
        placeholder="메시지를 입력하세요..."
        autoFocus
      />
    );
    expect(field()).toBe(document.activeElement);
  });

  test("idle이면 다른 칸에서 쓰던 커서를 빼앗지 않는다", () => {
    const other = document.createElement("input");
    document.body.appendChild(other);
    other.focus();
    view = mount(<ChatInputBar value="" onChange={() => {}} onSend={() => {}} autoFocus="idle" />);
    expect(document.activeElement).toBe(other);
    view.unmount();
    other.remove();
    view = mount(<ChatInputBar value="" onChange={() => {}} onSend={() => {}} autoFocus="idle" />);
    expect(field()).toBe(document.activeElement);
  });

  test("autoFocus leaves a touch device's keyboard closed", () => {
    const original = window.matchMedia;
    window.matchMedia = ((query: string) => ({
      matches: query === "(pointer: coarse)",
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    })) as typeof window.matchMedia;
    try {
      view = mount(
        <ChatInputBar
          value=""
          onChange={() => {}}
          onSend={() => {}}
          placeholder="메시지를 입력하세요..."
          autoFocus
        />
      );
      expect(field()).not.toBe(document.activeElement);
    } finally {
      window.matchMedia = original;
    }
  });

  test("leaves focus alone when the field opens without autoFocus", () => {
    view = mount(
      <ChatInputBar
        value=""
        onChange={() => {}}
        onSend={() => {}}
        placeholder="메시지를 입력하세요..."
      />
    );
    expect(field()).not.toBe(document.activeElement);
  });

  test("focusNonce moves the cursor to the end of the field for a reply", () => {
    const value = "> 인용\n\n쓰던 글";
    view = mount(
      <ChatInputBar
        value={value}
        onChange={() => {}}
        onSend={() => {}}
        focusNonce={0}
      />
    );
    const input = field();
    expect(input).not.toBe(document.activeElement);

    view.rerender(
      <ChatInputBar
        value={value}
        onChange={() => {}}
        onSend={() => {}}
        focusNonce={1}
      />
    );

    expect(field()).toBe(document.activeElement);
    expect(field()?.selectionStart).toBe(value.length);
  });
});

describe("ChatInputBar compose requests", () => {
  test("composeChannel로 온 부탁은 쓰던 글 뒤에 붙여 채운다", () => {
    const changes: string[] = [];
    const view = mount(
      <ChatInputBar value="속도" onChange={(next) => changes.push(next)} onSend={() => {}} composeChannel="alter" />
    );
    act(() => {
      requestCompose("other", "다른 창 글");
      requestCompose("alter", "「테트리스」에서 고칠 점: ");
    });
    expect(changes).toEqual(["속도\n「테트리스」에서 고칠 점: "]);
    view.unmount();
  });
});

describe("ChatInputBar suggestion", () => {
  const TIP = "이번 주 일정을 정리해 줘";
  let view: ReturnType<typeof mount>;

  const show = (value: string, onKeyDown?: () => void) => {
    const changes: string[] = [];
    const sent: string[] = [];
    view = mount(
      <ChatInputBar value={value} onChange={(next) => changes.push(next)} onSend={() => sent.push(value)} suggestion={TIP} onKeyDown={onKeyDown} />
    );
    return { changes, sent };
  };
  const press = (key: string, init: KeyboardEventInit = {}) => {
    const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init });
    act(() => {
      field()?.dispatchEvent(event);
    });
    return event;
  };

  afterEach(() => {
    view?.unmount();
  });

  test.each(["ArrowRight", "Tab"])("빈 칸에 흐리게 보이고 %s로 넣는다", (key) => {
    const { changes, sent } = show("");
    expect(field()?.getAttribute("placeholder")).toBe(TIP);
    expect(press(key).defaultPrevented).toBe(true);
    expect(changes).toEqual([TIP]);
    expect(sent).toEqual([]);
  });

  test("받는 쪽이 키를 따로 다뤄도 추천 글을 넣는다", () => {
    const onKeyDown = jest.fn();
    const { changes } = show("", onKeyDown);
    press("Tab");
    expect(changes).toEqual([TIP]);
    expect(onKeyDown).not.toHaveBeenCalled();
  });

  test("글이 있으면 방향키와 Tab은 평소 하던 일을 한다", () => {
    const { changes } = show("내일");
    expect(press("ArrowRight").defaultPrevented).toBe(false);
    expect(press("Tab").defaultPrevented).toBe(false);
    expect(changes).toEqual([]);
  });

  test("한글을 조합하는 중이거나 다른 키와 함께 누르면 넣지 않는다", () => {
    const { changes } = show("");
    press("ArrowRight", { isComposing: true });
    press("ArrowRight", { keyCode: 229 } as KeyboardEventInit);
    expect(press("Tab", { shiftKey: true }).defaultPrevented).toBe(false);
    press("ArrowRight", { metaKey: true });
    press("ArrowLeft");
    expect(changes).toEqual([]);
  });

  test("손가락으로 쓰는 기기에는 보이지 않는다", () => {
    const original = window.matchMedia;
    window.matchMedia = ((query: string) => ({ matches: query === "(pointer: coarse)", media: query })) as typeof window.matchMedia;
    try {
      const { changes } = show("");
      expect(field()?.getAttribute("placeholder")).toBeNull();
      press("Tab");
      expect(changes).toEqual([]);
    } finally {
      window.matchMedia = original;
    }
  });
});

// 2026-12-19: Alter 입력 칸 안내 글을 뺐다. 안내 글이 없어도 읽기 프로그램은 칸 이름을 읽는다.
describe("ChatInputBar label", () => {
  test("안내 글 없이 칸 이름만 줄 수 있다", () => {
    const view = mount(<ChatInputBar value="" onChange={() => {}} onSend={() => {}} inputLabel="Alter에게 보낼 말" />);
    expect(field()?.getAttribute("placeholder")).toBeNull();
    expect(field()?.getAttribute("aria-label")).toBe("Alter에게 보낼 말");
    view.unmount();
  });
});

// 2026-12-28: Alter는 스킬 단추와 남은 양을 입력 상자 안 아랫줄에 둔다(「한 상자」).
describe("ChatInputBar tools", () => {
  const order = () =>
    Array.from(document.querySelectorAll("textarea, button")).map((el) => el.id || el.tagName + (el === document.querySelector("textarea") ? "" : ":send"));

  test("두 줄 상자는 글, 왼쪽 단추, 도구, 보내기 차례다", () => {
    const view = mount(<ChatInputBar value="" onChange={() => {}} onSend={() => {}} leftSlot={<button id="plus" />} toolSlot={<button id="who" />} />);
    expect(order()).toEqual(["TEXTAREA", "plus", "who", "BUTTON:send"]);
    view.unmount();
  });

  test("도구가 없으면 예전처럼 한 줄이다", () => {
    const view = mount(<ChatInputBar value="" onChange={() => {}} onSend={() => {}} leftSlot={<button id="plus" />} />);
    expect(order()).toEqual(["plus", "TEXTAREA", "BUTTON:send"]);
    view.unmount();
  });
});
