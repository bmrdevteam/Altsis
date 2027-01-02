import { fireEvent, render, screen } from "@testing-library/react";
import FieldAddToolbar from "./FieldAddToolbar";

const show = (canAddAiChat = true) => {
  const onAdd = jest.fn();
  render(<FieldAddToolbar canAddAiChat={canAddAiChat} onAdd={onAdd} onAddCanvas={jest.fn()} onAddDeposit={jest.fn()} />);
  return onAdd;
};

test("승인 항목을 바로 넣는다", () => {
  const onAdd = show();
  fireEvent.click(screen.getByRole("button", { name: "승인" }));
  expect(onAdd).toHaveBeenCalledWith("approval");
});

test("단추마다 이름이 있고, AI 챗봇은 쓸 수 있을 때만 나온다", () => {
  show(false);
  expect(screen.getAllByRole("button").map((button) => button.getAttribute("aria-label"))).not.toContain(null);
  expect(screen.queryByRole("button", { name: "AI 챗봇" })).toBeNull();
});
