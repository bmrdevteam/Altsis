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

test("머리글로 줄을 세우고 글 칸(수업명)을 여는 것도 단추로 한다", () => {
  const open = jest.fn();
  render(
    <Table
      type="object-array"
      data={[{ grade: "1학년", classTitle: "화학" }, { grade: "1학년", classTitle: "국어" }]}
      header={[
        { text: "선택", type: "checkbox" },
        { text: "학년", key: "grade", type: "text" },
        { text: "수업명", key: "classTitle", type: "text", onClick: open },
      ]}
    />
  );
  expect(screen.getByRole("checkbox", { name: "화학" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "국어" }));
  expect(open).toHaveBeenCalledTimes(1);
  expect(open).toHaveBeenCalledWith(expect.objectContaining({ classTitle: "국어" }));

  const head = screen.getByRole("columnheader", { name: "수업명" });
  const titles = () => screen.getAllByRole("button", { name: /화학|국어/ }).map((one) => one.textContent);
  expect(head).not.toHaveAttribute("aria-sort");
  fireEvent.click(screen.getByRole("button", { name: "수업명" }));
  expect(titles()).toEqual(["국어", "화학"]);
  expect(head).toHaveAttribute("aria-sort", "ascending");
  fireEvent.click(screen.getByRole("button", { name: "수업명" }));
  expect(titles()).toEqual(["화학", "국어"]);
  expect(head).toHaveAttribute("aria-sort", "descending");
});
