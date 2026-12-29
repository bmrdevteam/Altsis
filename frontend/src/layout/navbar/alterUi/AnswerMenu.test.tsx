import { fireEvent, render, screen } from "@testing-library/react";
import { AnswerMenu, placeMenu } from "./AnswerMenu";

describe("답 메뉴 자리", () => {
  const view = { w: 400, h: 800 };
  const size = { w: 240, h: 200 };
  it("누른 자리 바로 아래에 띄운다", () => {
    expect(placeMenu({ x: 20, y: 100 }, size, view)).toEqual({ left: 20, top: 108 });
  });
  it("오른쪽으로 넘치면 화면 안으로 당긴다", () => {
    expect(placeMenu({ x: 300, y: 100 }, size, view).left).toBe(400 - 240 - 8);
    expect(placeMenu({ x: -50, y: 100 }, size, view).left).toBe(8);
  });
  it("아래가 모자라면 누른 자리 위로 띄운다", () => {
    expect(placeMenu({ x: 20, y: 700 }, size, view).top).toBe(700 - 200 - 8);
  });
});

test("메뉴가 뜨면 첫 항목에 초점이 가고 Esc로 닫힌다", () => {
  const onClose = jest.fn();
  render(<AnswerMenu at={{ x: 10, y: 10 }} onClose={onClose} items={[{ key: "copy", label: "복사", icon: null, onSelect: jest.fn() }]} />);
  const first = screen.getByRole("menuitem", { name: "복사" });
  // 숨긴 것(visibility: hidden)에는 초점이 가지 않는다
  expect(screen.getByRole("menu").style.visibility).toBe("");
  expect(document.activeElement).toBe(first);
  fireEvent.keyDown(first, { key: "Escape" });
  expect(onClose).toHaveBeenCalled();
});
