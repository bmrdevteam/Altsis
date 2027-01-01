import { useRef } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { useDropdownClose } from "./useDropdownClose";

const List = ({ onClose }: { onClose: () => void }) => {
  const ref = useRef<HTMLDivElement>(null);
  useDropdownClose(ref, onClose);
  return <div ref={ref}>글꼴 목록</div>;
};

test("편집기가 Esc를 먼저 써도 펼친 목록만 닫고, 전체 화면까지 가지 않는다", () => {
  const onClose = jest.fn();
  const behind = jest.fn();
  window.addEventListener("keydown", behind);
  render(
    <>
      <textarea aria-label="글" onKeyDown={(event) => event.preventDefault()} />
      <List onClose={onClose} />
    </>
  );
  fireEvent.keyDown(screen.getByLabelText("글"), { key: "a" });
  expect([onClose.mock.calls.length, behind.mock.calls.length]).toEqual([0, 1]);
  fireEvent.keyDown(screen.getByLabelText("글"), { key: "Escape" });
  expect([onClose.mock.calls.length, behind.mock.calls.length]).toEqual([1, 1]);
  window.removeEventListener("keydown", behind);
});

test("바깥을 누르면 닫고 안을 누르면 그대로 둔다", () => {
  const onClose = jest.fn();
  render(<List onClose={onClose} />);
  fireEvent.mouseDown(screen.getByText("글꼴 목록"));
  expect(onClose).not.toHaveBeenCalled();
  fireEvent.mouseDown(document.body);
  expect(onClose).toHaveBeenCalledTimes(1);
});
