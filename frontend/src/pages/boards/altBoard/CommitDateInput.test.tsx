import { fireEvent, render } from "@testing-library/react";
import { CommitDateInput, dateRangeError } from "./CommitDateInput";

const field = (c: HTMLElement) => c.querySelector("input") as HTMLInputElement;

test("키보드로 치는 도중에는 정하지 않고, 칸을 떠날 때 한 번 정한다(#2623)", () => {
  const onCommit = jest.fn();
  const { container } = render(<CommitDateInput value="" onCommit={onCommit} />);
  const input = field(container);
  fireEvent.keyDown(input, { key: "2" });
  fireEvent.change(input, { target: { value: "0002-12-29" } });
  fireEvent.change(input, { target: { value: "2026-12-29" } });
  expect(onCommit).not.toHaveBeenCalled();
  fireEvent.blur(input);
  expect(onCommit).toHaveBeenCalledWith("2026-12-29");
});

test("달력에서 고르면 바로 정한다", () => {
  const onCommit = jest.fn();
  const { container } = render(<CommitDateInput value="" clearOnCommit onCommit={onCommit} />);
  fireEvent.change(field(container), { target: { value: "2026-12-29" } });
  expect(onCommit).toHaveBeenCalledWith("2026-12-29");
});

test("시작·끝 밖", () => {
  expect(dateRangeError("2026-12-20", "2026-12-28")).toEqual({ key: "renderer.error.minDate", date: "2026-12-28" });
  expect(dateRangeError("2026-12-29", "2026-12-28")).toBeNull();
});
