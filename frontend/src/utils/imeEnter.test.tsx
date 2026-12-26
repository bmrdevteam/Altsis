import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { guardImeEnter } from "./imeEnter";

let release = () => {};
beforeEach(() => {
  release = guardImeEnter();
});
afterEach(() => release());

/** Alter 입력 칸처럼 Enter로 보내고 비운다 */
const Box = ({ onSend }: { onSend: (text: string) => void }) => {
  const [text, setText] = useState("");
  return (
    <textarea
      aria-label="말"
      value={text}
      onChange={(event) => setText(event.target.value)}
      onKeyDown={(event) => {
        if (event.key !== "Enter" || event.shiftKey) return;
        event.preventDefault();
        onSend(text);
        setText("");
      }}
    />
  );
};

test("한글을 조합하다 누른 Enter는 한 번만, 글 전체를 보낸다", () => {
  const onSend = jest.fn();
  render(<Box onSend={onSend} />);
  const box = screen.getByLabelText("말") as HTMLTextAreaElement;
  fireEvent.change(box, { target: { value: "광합성 발표 자료" } });
  // 크롬: 조합 중 Enter → 조합 끝(끝 글자가 칸에 다시 들어온다) → Enter 한 번 더
  fireEvent.keyDown(box, { key: "Enter", keyCode: 229, isComposing: true });
  expect(onSend).not.toHaveBeenCalled();
  fireEvent.compositionEnd(box, { data: "료" });
  fireEvent.keyDown(box, { key: "Enter", keyCode: 13 });
  expect(onSend.mock.calls).toEqual([["광합성 발표 자료"]]);
  expect(box.value).toBe("");
});

test("사파리처럼 조합을 끝낸 뒤 알리는 Enter(229)도 거른다", () => {
  const onSend = jest.fn();
  render(<Box onSend={onSend} />);
  fireEvent.keyDown(screen.getByLabelText("말"), { key: "Enter", keyCode: 229 });
  expect(onSend).not.toHaveBeenCalled();
});

test("글 편집기와 다른 키는 건드리지 않는다", () => {
  const seen = jest.fn();
  render(
    <div onKeyDown={(event) => seen(event.key)}>
      <div data-testid="editor" contentEditable suppressContentEditableWarning />
      <input aria-label="칸" />
    </div>
  );
  fireEvent.keyDown(screen.getByTestId("editor"), { key: "Enter", keyCode: 229, isComposing: true });
  fireEvent.keyDown(screen.getByLabelText("칸"), { key: "Tab", keyCode: 229, isComposing: true });
  expect(seen.mock.calls).toEqual([["Enter"], ["Tab"]]);
});
