/** 표의 누르는 칸은 키보드로도 갈 수 있는 단추이고, 한 번 누르면 한 번만 일한다. */
import { fireEvent, render, screen } from "@testing-library/react";
import Table from "./Table";

test("「자세히」·상태·체크 칸이 단추다", () => {
  const open = jest.fn();
  const press = jest.fn();
  render(
    <Table
      type="object-array"
      data={[{ userName: "한지우", state: "on" }, { userName: "윤서준", state: "off" }]}
      header={[
        { text: "선택", type: "checkbox" },
        { text: "이름", key: "userName", type: "text" },
        { text: "상태", key: "state", type: "status", status: { on: { text: "켜짐", onClick: press }, off: { text: "꺼짐" } } },
        { text: "자세히", type: "button", onClick: open },
      ]}
    />
  );
  fireEvent.click(screen.getAllByRole("button", { name: "자세히" })[1]);
  expect(open).toHaveBeenCalledTimes(1);
  expect(open).toHaveBeenCalledWith(expect.objectContaining({ userName: "윤서준" }));
  fireEvent.click(screen.getByRole("button", { name: "켜짐" }));
  expect(press).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("button", { name: "꺼짐" })).toBeNull();
  const check = screen.getByRole("checkbox", { name: "한지우" });
  fireEvent.click(check);
  expect(check).toBeChecked();
  expect(screen.getByRole("checkbox", { name: "전체 선택" })).toBePartiallyChecked();
});
