import { fireEvent, render, screen } from "@testing-library/react";
import FormCardTitle from "./FormCardTitle";

test("할 수 있는 일 가운데 맨 앞의 것을 연다", () => {
  const mine = jest.fn();
  const records = jest.fn();
  render(<FormCardTitle title="주간 성찰" actions={[false, mine, undefined, records]} />);
  fireEvent.click(screen.getByRole("button", { name: "주간 성찰" }));
  expect([mine.mock.calls.length, records.mock.calls.length]).toEqual([1, 0]);
});

test("할 수 있는 일이 없으면 단추로 만들지 않는다", () => {
  render(<FormCardTitle title="주간 성찰" actions={[false, undefined]} />);
  expect(screen.queryByRole("button")).toBeNull();
  expect(screen.getByText("주간 성찰")).toBeInTheDocument();
});
