/** 수식 창: 새로 넣을 때는 빈 칸에서 시작하고(보기 글은 placeholder), 고칠 때는 그 수식에서 시작한다 */
import { fireEvent, render, screen } from "@testing-library/react";
import MathInsertDialog from "./MathInsertDialog";

test("새로 넣을 때는 비어 있고, 쓴 것만 들어간다", () => {
  const onSubmit = jest.fn();
  render(<MathInsertDialog onSubmit={onSubmit} onClose={jest.fn()} />);
  const box = screen.getByPlaceholderText("E = mc^2");
  const insert = screen.getByRole("button", { name: "삽입" });
  expect(box).toHaveValue("");
  expect(insert).toBeDisabled();
  fireEvent.change(box, { target: { value: "a+b" } });
  fireEvent.click(insert);
  expect(onSubmit).toHaveBeenCalledWith("a+b", "inline");
});

test("고칠 때는 있던 수식이 들어 있다", () => {
  render(<MathInsertDialog initialLatex="x^2" onSubmit={jest.fn()} onClose={jest.fn()} />);
  expect(screen.getByPlaceholderText("E = mc^2")).toHaveValue("x^2");
});
