import "i18n";
import { fireEvent, render, screen } from "@testing-library/react";
import ColorPicker from "./ColorPicker";

test("단추에 이름이 있고, 고르면 닫힌다", () => {
  const onChange = jest.fn();
  render(<ColorPicker value="#4285f4" onChange={onChange} />);
  const trigger = screen.getByRole("button", { name: "색상 선택" });
  fireEvent.click(trigger);
  expect(trigger).toHaveAttribute("aria-expanded", "true");
  fireEvent.click(screen.getByRole("button", { name: "#ef5350" }));
  expect(onChange).toHaveBeenCalledWith("#ef5350");
  expect(trigger).toHaveAttribute("aria-expanded", "false");
});

test("곁에 적힌 이름을 단추의 이름으로 쓰고, Esc로 닫는다", () => {
  render(<ColorPicker ariaLabel="메모" value="#4285f4" onChange={jest.fn()} />);
  const trigger = screen.getByRole("button", { name: "메모" });
  fireEvent.click(trigger);
  fireEvent.keyDown(window, { key: "Escape" });
  expect(trigger).toHaveAttribute("aria-expanded", "false");
  expect(trigger).toHaveFocus();
});
