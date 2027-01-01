/** 새 줄의 단추 칸: 아직 없는 줄이라 누를 것이 없으니 비워 둔다. 있는 줄의 단추는 그대로다. */
import { fireEvent, render, screen } from "@testing-library/react";
import Table from "./Table";

it("새 줄에는 「자세히」가 없고, 있는 줄의 「자세히」는 그 줄로 눌린다", () => {
  const open = jest.fn();
  render(
    <Table
      type="object-array"
      data={[{ label: "종합의견" }]}
      onChange={jest.fn()}
      header={[
        { text: "이름", key: "label", type: "text" },
        { text: "자세히", type: "button", onClick: open },
        { text: "수정", type: "rowEdit" },
      ]}
    />
  );
  const newRow = screen.getByText("추가").closest("tr") as HTMLElement;
  expect(newRow.textContent).toBe("추가");
  expect(newRow.querySelectorAll("td")).toHaveLength(3);
  const buttons = screen.getAllByRole("button", { name: /자세히/ });
  fireEvent.click(buttons[buttons.length - 1]);
  expect(open).toHaveBeenCalledWith(expect.objectContaining({ label: "종합의견" }));
});
