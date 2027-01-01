/** 방 줄: 이름이 단추라 키보드로도 열리고, 한 번 누르면 한 번만 열린다. */
import "i18n";
import { fireEvent, render, screen } from "@testing-library/react";
import ChatListRow from "./ChatListRow";

test("이름 단추로 연다. 줄의 메뉴를 눌러서는 열리지 않고 Esc로 메뉴가 닫힌다", () => {
  const open = jest.fn();
  render(<ChatListRow title="한지우" count={2} active onClick={open} menuItems={[{ key: "pin", label: "고정", onClick: jest.fn() }]} />);
  const row = screen.getByRole("button", { name: "한지우 (2)" });
  expect(row).toHaveAttribute("aria-current", "true");
  fireEvent.click(row);
  expect(open).toHaveBeenCalledTimes(1);

  fireEvent.click(screen.getByRole("button", { name: "메뉴" }));
  expect(screen.getByRole("button", { name: "고정" })).toBeTruthy();
  fireEvent.keyDown(document.body, { key: "Escape" });
  expect(screen.queryByRole("button", { name: "고정" })).toBeNull();
  expect(open).toHaveBeenCalledTimes(1);
});

test("여럿을 고르는 중에는 체크 칸만 키보드를 받는다", () => {
  render(<ChatListRow title="한지우" selectable onClick={jest.fn()} onToggleSelect={jest.fn()} />);
  expect(screen.queryByRole("button")).toBeNull();
  expect(screen.getByRole("checkbox")).toBeTruthy();
});
