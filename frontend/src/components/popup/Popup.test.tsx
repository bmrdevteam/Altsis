import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import Popup from "./Popup";

const Screen = () => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>열기</button>
      {open && (
        <Popup title="일정 추가" setState={setOpen} closeBtn footer={<button>저장</button>}>
          <input aria-label="제목" />
        </Popup>
      )}
    </>
  );
};
const openPopup = () => {
  render(<Screen />);
  const opener = screen.getByRole("button", { name: "열기" });
  opener.focus();
  fireEvent.click(opener);
  return opener;
};

test("창은 제목이 이름인 dialog이고, 닫기에도 이름이 있다", () => {
  openPopup();
  expect(screen.getByRole("dialog", { name: "일정 추가" })).toHaveAttribute("aria-modal", "true");
  fireEvent.click(screen.getByRole("button", { name: "닫기" }));
  expect(screen.queryByRole("dialog")).toBeNull();
});

test("열면 초점이 창으로 가고 Tab은 창 안에서 돌며, Esc로 닫으면 열던 단추로 돌아온다", () => {
  const opener = openPopup();
  const dialog = screen.getByRole("dialog");
  expect(document.activeElement).toBe(dialog);
  const close = screen.getByRole("button", { name: "닫기" });
  const save = screen.getByRole("button", { name: "저장" });
  fireEvent.keyDown(dialog, { key: "Tab", shiftKey: true });
  expect(document.activeElement).toBe(save);
  fireEvent.keyDown(save, { key: "Tab" });
  expect(document.activeElement).toBe(close);
  fireEvent.keyDown(close, { key: "Escape" });
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.activeElement).toBe(opener);
});

test("제목이 없는 창은 내용이 이름이고, 안의 칸이 받은 초점은 빼앗지 않는다", () => {
  render(
    <Popup setState={jest.fn()}>
      <label>보내는 중<input autoFocus /></label>
    </Popup>,
  );
  expect(screen.getByRole("dialog", { name: "보내는 중" })).toBeTruthy();
  expect(document.activeElement).toBe(screen.getByRole("textbox"));
});
