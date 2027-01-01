import { fireEvent, render, screen } from "@testing-library/react";
import TablePager, { typedPage } from "./TablePager";

test("앞뒤 단추는 이름이 있고, 끝에서는 눌리지 않는다", () => {
  const onPage = jest.fn();
  const pager = (pageIndex: number, pageCount = 3) => (
    <TablePager pageIndex={pageIndex} pageCount={pageCount} pageBy={10} onPage={onPage} onPageBy={jest.fn()} />
  );
  const { rerender } = render(pager(1));
  expect(screen.getByRole("button", { name: "이전 쪽" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "다음 쪽" }));
  expect(onPage).toHaveBeenLastCalledWith(2);
  rerender(pager(3));
  expect(screen.getByRole("button", { name: "다음 쪽" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "이전 쪽" }));
  expect(onPage).toHaveBeenLastCalledWith(2);
  rerender(pager(1, 0));
  expect(screen.getByRole("button", { name: "다음 쪽" })).toBeDisabled();
});

test("친 쪽 번호는 있는 쪽으로 맞춘다", () => {
  expect(typedPage("3", 12)).toBe(3);
  expect(typedPage("12", 12)).toBe(12);
  expect(typedPage("13", 5)).toBe(3);
  expect(typedPage("19", 5)).toBe(5);
  expect([typedPage("", 5), typedPage("0", 5), typedPage("글", 5), typedPage("2", 0)]).toEqual([1, 1, 1, 1]);
});
