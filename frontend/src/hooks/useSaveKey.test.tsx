import { fireEvent, render, screen } from "@testing-library/react";
import useSaveKey from "./useSaveKey";

const Screen = ({ onSave }: { onSave?: () => void }) => {
  useSaveKey(onSave);
  return <input onKeyDown={(event) => event.stopPropagation()} />;
};
/** 브라우저의 「페이지 저장」이 막혔으면 false */
const press = (init: KeyboardEventInit) => fireEvent.keyDown(screen.getByRole("textbox"), init);

test("Ctrl+S와 ⌘S로 저장하고 브라우저의 저장 창을 막는다. 한글 자판이어도, 칸이 키를 멈춰도 된다", () => {
  const onSave = jest.fn();
  render(<Screen onSave={onSave} />);
  expect(press({ key: "s", code: "KeyS", ctrlKey: true })).toBe(false);
  expect(press({ key: "ㄴ", code: "KeyS", metaKey: true })).toBe(false);
  expect(onSave).toHaveBeenCalledTimes(2);
});

test("누르고 있으면 한 번만 저장하고, 다른 단축키는 건드리지 않는다", () => {
  const onSave = jest.fn();
  render(<Screen onSave={onSave} />);
  expect(press({ key: "s", code: "KeyS", ctrlKey: true, repeat: true })).toBe(false);
  expect(press({ key: "s", code: "KeyS" })).toBe(true);
  expect(press({ key: "S", code: "KeyS", ctrlKey: true, shiftKey: true })).toBe(true);
  expect(onSave).not.toHaveBeenCalled();
});

test("저장할 수 없는 때는 브라우저에 맡긴다", () => {
  render(<Screen />);
  expect(press({ key: "s", code: "KeyS", ctrlKey: true })).toBe(true);
});
