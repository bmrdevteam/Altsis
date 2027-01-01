/** 자료가 없는 표는 머리글만 남기지 않고 한 줄로 알린다. 받는 중이거나 새 줄을 쓰는 표에는 두지 않는다. */
import { fireEvent, render, screen } from "@testing-library/react";
import Table, { TTableHeader } from "./Table";

const NONE = "표시할 항목이 없습니다";
const header: TTableHeader[] = [
  { text: "이름", key: "userName", type: "text" },
  { text: "ID", key: "userId", type: "text" },
];

test("자료가 없으면 표 전체 폭의 한 줄로 알린다", () => {
  render(<Table type="object-array" data={[]} header={header} />);
  expect(screen.getByText(NONE)).toHaveAttribute("colspan", "2");
});

test.each([
  ["받는 중", undefined, header],
  ["새 줄을 쓰는 표", [], [...header, { text: "추가", type: "rowEdit" } as TTableHeader]],
  ["자료가 있는 표", [{ _id: "1", userName: "한지우", userId: "a" }], header],
])("%s에는 나오지 않는다", (_name, data, columns) => {
  render(<Table type="object-array" data={data} header={columns} />);
  expect(screen.queryByText(NONE)).toBeNull();
});

test("화면이 정한 안내가 있으면 그것만 나온다", () => {
  render(<Table type="object-array" data={[]} header={header} emptyState={{ title: "학생이 없습니다", noResultTitle: () => "" }} />);
  expect(screen.getByText("학생이 없습니다")).toBeTruthy();
  expect(screen.queryByText(NONE)).toBeNull();
});

test("화면이 직접 찾는 표도 찾은 줄이 없으면 그렇게 알리고 지울 수 있다", () => {
  const onSearchChange = jest.fn();
  render(<Table type="object-array" control data={[]} header={header} searchValue="없는사람" onSearchChange={onSearchChange} />);
  expect(screen.getByText("검색 결과가 없습니다")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "검색 지우기" }));
  expect(onSearchChange).toHaveBeenCalledWith("");
});
