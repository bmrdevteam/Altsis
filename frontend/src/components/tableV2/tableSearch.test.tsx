/** 표 안의 찾기: 어느 칸으로 줄을 세워도 찾은 줄이 그대로이고, 보이는 글이면 어느 칸이든 찾는다. */
import { fireEvent, render, screen } from "@testing-library/react";
import Table, { TTableHeader } from "./Table";

const header: TTableHeader[] = [
  { text: "No", key: "tableRowIndex", type: "text" },
  { text: "이름", key: "userName", type: "text" },
  { text: "ID", key: "userId", type: "text" },
  { text: "등급", key: "auth", type: "status", status: { admin: { text: "관리자" }, member: { text: "멤버" } } },
  { text: "학교", key: "school", type: "text" },
];
const data = [
  { _id: "66ab", userName: "한지우", userId: "Admin01", auth: "admin", school: "햇살중" },
  { _id: "66cd", userName: "윤서준", userId: "admin02", auth: "member", school: "별빛고" },
  { _id: "66ef", userName: "최하람", userId: "stu1", auth: "member", school: "별빛고" },
];
const names = () => screen.queryAllByText(/한지우|윤서준|최하람/).map((one) => one.textContent);
const find = (value: string) => fireEvent.change(screen.getByPlaceholderText("검색"), { target: { value } });

beforeEach(() => render(<Table type="object-array" control data={data} header={header} />));

test("찾은 뒤 다른 칸으로 줄을 세워도 찾은 줄은 그대로이고 순서만 바뀐다", () => {
  find("admin");
  expect(names()).toEqual(["한지우", "윤서준"]);
  fireEvent.click(screen.getByRole("button", { name: "학교" }));
  expect(names()).toEqual(["윤서준", "한지우"]);
});

test("상태 칸은 보이는 이름으로 찾고, 보이지 않는 값(줄 번호·기록 번호)은 찾지 않는다", () => {
  find("관리자");
  expect(names()).toEqual(["한지우"]);
  find("66ab");
  expect(names()).toEqual([]);
  find("3");
  expect(names()).toEqual([]);
});

test("찾은 줄이 없으면 알리고, 검색을 지우면 모두 돌아온다", () => {
  expect(screen.queryByText("검색 결과가 없습니다")).toBeNull();
  find("없는사람");
  expect(screen.getByText("검색 결과가 없습니다")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "검색 지우기" }));
  expect(names()).toHaveLength(3);
});
