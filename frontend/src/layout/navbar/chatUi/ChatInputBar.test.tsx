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

// 2026-12-19: Alter 입력 칸 안내 글을 뺐다. 안내 글이 없어도 읽기 프로그램은 칸 이름을 읽는다.
describe("ChatInputBar label", () => {
  test("안내 글 없이 칸 이름만 줄 수 있다", () => {
    const view = mount(<ChatInputBar value="" onChange={() => {}} onSend={() => {}} inputLabel="Alter에게 보낼 말" />);
    expect(field()?.getAttribute("placeholder")).toBeNull();
    expect(field()?.getAttribute("aria-label")).toBe("Alter에게 보낼 말");
    view.unmount();
  });
});
