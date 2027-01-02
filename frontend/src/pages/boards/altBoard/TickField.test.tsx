import { fireEvent, render, screen } from "@testing-library/react";
import TickField from "./TickField";

test("누르면 체크되고, 다시 누르면 답하지 않은 것이 된다", () => {
  const change = jest.fn();
  const { rerender } = render(<TickField checked={false} onChange={change} />);
  fireEvent.click(screen.getByRole("checkbox", { name: "예" }));
  expect(change).toHaveBeenLastCalledWith(true);
  rerender(<TickField checked onChange={change} />);
  fireEvent.click(screen.getByRole("checkbox", { name: "예" }));
  expect(change).toHaveBeenLastCalledWith("");
});
