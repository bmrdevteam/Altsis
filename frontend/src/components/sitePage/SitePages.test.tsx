import { fireEvent, render, screen } from "@testing-library/react";
import SitePages from "./SitePages";

const pages = [
  { id: "page-1", name: "홈" },
  { id: "page-2", name: "입학" },
];
const setup = (props = {}) => {
  const engine = { turn: jest.fn(), editPages: jest.fn() };
  const onNaming = jest.fn();
  render(<SitePages pages={pages} page="page-1" engine={() => engine as any} onAdd={jest.fn()} naming={null} onNaming={onNaming} {...props} />);
  return { engine, onNaming };
};

test("누르면 그 쪽으로 가고, 첫 쪽은 앞으로 옮길 수 없다", () => {
  const { engine } = setup();
  fireEvent.click(screen.getByRole("tab", { name: "입학" }));
  expect(engine.turn).toHaveBeenCalledWith("page-2");
  expect(screen.getByRole("button", { name: "앞으로 옮기기" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "뒤로 옮기기" })).toBeEnabled();
});

test("이름은 Enter로 바꾸고 Esc로 그만둔다", () => {
  const { engine, onNaming } = setup({ naming: "page-2" });
  const input = screen.getByRole("textbox", { name: "쪽 이름" });
  fireEvent.keyDown(input, { key: "Escape" });
  expect(engine.editPages).not.toHaveBeenCalled();
  fireEvent.change(input, { target: { value: "급식" } });
  fireEvent.keyDown(input, { key: "Enter" });
  expect(engine.editPages).toHaveBeenCalledTimes(1);
  expect(onNaming).toHaveBeenCalledWith(null);
});

test("한 쪽뿐이면 보이지 않는다", () => {
  setup({ pages: [], page: null });
  expect(screen.queryByRole("tablist")).not.toBeInTheDocument();
});
