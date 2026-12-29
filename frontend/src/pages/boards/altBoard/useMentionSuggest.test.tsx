import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import ChatInputBar from "layout/navbar/chatUi/ChatInputBar";
import BoardChatMentionSuggest from "./BoardChatMentionSuggest";
import { useMentionSuggest } from "./useMentionSuggest";

const people = [
  { user: "1", userId: "haneul", userName: "김하늘" },
  { user: "2", userId: "hana", userName: "김하나" },
];

const Composer = ({ onSend, baseKeyDown }: { onSend: (text: string) => void; baseKeyDown?: () => void }) => {
  const [text, setText] = useState("");
  const mention = useMentionSuggest({
    text, setText, candidates: people, afterPick: () => undefined, onSend: () => onSend(text), baseKeyDown,
  });
  return (
    <>
      <BoardChatMentionSuggest list={mention.list} active={mention.active} onPick={mention.pick} />
      <ChatInputBar value={text} onChange={setText} onSend={() => onSend(text)} onKeyDown={mention.onKeyDown} />
    </>
  );
};

const setup = (baseKeyDown?: () => void) => {
  const onSend = jest.fn();
  render(<Composer onSend={onSend} baseKeyDown={baseKeyDown} />);
  const box = screen.getByRole("textbox") as HTMLTextAreaElement;
  const type = (value: string) => fireEvent.change(box, { target: { value } });
  const press = (key: string, more = {}) => fireEvent.keyDown(box, { key, ...more });
  return { onSend, box, type, press };
};

describe("채팅에서 @로 사람 고르기", () => {
  it("목록이 떠 있을 때 Enter는 보내지 않고 첫 사람을 넣는다", () => {
    const { onSend, box, type, press } = setup();
    type("안녕 @김");
    press("Enter");
    expect(onSend).not.toHaveBeenCalled();
    expect(box.value).toBe("안녕 @김하늘 ");
    press("Enter");
    expect(onSend).toHaveBeenCalledWith("안녕 @김하늘 ");
  });

  it("아래 화살표로 옮겨 Tab으로 넣는다", () => {
    const { box, type, press } = setup();
    type("@김");
    press("ArrowDown");
    expect(screen.getAllByRole("option")[1]).toHaveAttribute("aria-selected", "true");
    press("Tab");
    expect(box.value).toBe("@김하나 ");
  });

  it("Esc로 닫으면 Enter가 그대로 보낸다", () => {
    const { onSend, type, press } = setup();
    type("@김");
    press("Escape");
    expect(screen.queryByRole("listbox")).toBeNull();
    press("Enter");
    expect(onSend).toHaveBeenCalledWith("@김");
  });

  it("이름을 끝까지 쳤거나 맞는 사람이 없으면 Enter가 보낸다", () => {
    const { onSend, type, press } = setup();
    type("@김하늘");
    press("Enter");
    type("회비 @5000");
    press("Enter");
    expect(onSend.mock.calls).toEqual([["@김하늘"], ["회비 @5000"]]);
  });

  it("한글을 짓는 중의 Enter와 Shift+Enter는 넣지도 보내지도 않는다", () => {
    const { onSend, box, type, press } = setup();
    type("@김");
    press("Enter", { isComposing: true });
    press("Enter", { shiftKey: true });
    press("ArrowDown", { isComposing: true });
    expect(box.value).toBe("@김");
    expect(onSend).not.toHaveBeenCalled();
  });

  it("고치는 중에는 목록이 쓰지 않은 키를 고치기 처리로 넘긴다", () => {
    const base = jest.fn();
    const { onSend, type, press } = setup(base);
    type("@김하늘");
    press("Enter");
    expect(base).toHaveBeenCalledTimes(1);
    expect(onSend).not.toHaveBeenCalled();
  });
});
