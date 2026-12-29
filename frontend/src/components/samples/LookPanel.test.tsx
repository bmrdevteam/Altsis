import { fireEvent, render, screen } from "@testing-library/react";
import "i18n";
import SiteLookPanel from "./SiteLookPanel";

const setup = () => {
  const calls = { onTry: jest.fn(), onPick: jest.fn(), onClose: jest.fn() };
  render(<SiteLookPanel worn={{ kind: "app", id: "indigo" }} html="<html><head></head><body></body></html>" {...calls} />);
  return calls;
};
const card = (name: string) => screen.getByRole("button", { name });
/** jsdom에는 PointerEvent가 없어 종류를 직접 단다 */
const point = (target: Element, pointerType: string) => {
  const event = new MouseEvent("pointerover", { bubbles: true });
  Object.defineProperty(event, "pointerType", { value: pointerType });
  fireEvent(target, event);
};

test("마우스를 올리면 입혀 보고, 누르면 벗은 뒤 고른다", () => {
  const { onTry, onPick } = setup();
  point(card("먹"), "mouse");
  expect(onTry).toHaveBeenLastCalledWith(expect.objectContaining({ id: "ink" }));
  expect(onPick).not.toHaveBeenCalled();
  fireEvent.click(card("먹"));
  expect(onTry).toHaveBeenLastCalledWith(null);
  expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ id: "ink" }));
});

test("손가락으로는 입혀 보기 없이 바로 고르고, 지금 스타일을 누르면 바뀌지 않는다", () => {
  const { onTry, onPick } = setup();
  point(card("먹"), "touch");
  expect(onTry).not.toHaveBeenCalled();
  expect(card("청람").getAttribute("aria-pressed")).toBe("true");
  fireEvent.click(card("청람"));
  expect(onPick).not.toHaveBeenCalled();
});

test("분위기를 고르면 그 스타일만 남는다", () => {
  setup();
  fireEvent.click(card("또렷한"));
  expect(screen.queryByRole("button", { name: "청람" })).toBeNull();
  expect(card("모눈")).not.toBeNull();
});
