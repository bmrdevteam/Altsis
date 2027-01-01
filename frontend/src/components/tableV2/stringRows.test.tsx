/** 글자 표(강의실): 저장이 막혀 부모가 옛 목록을 다시 주면, 더했던 줄이 남지 않는다(#2566) */
import { fireEvent, render, screen, within } from "@testing-library/react";
import Table from "./Table";

test.each([[["101"]], [["101", "102"]]])("저장이 막히면 표는 저장된 목록(%j)으로 돌아온다", (saved) => {
  const header = [{ text: "이름", key: "0", type: "text" as const }, { text: "수정", type: "rowEdit" as const }];
  const table = (data: string[]) => <Table type="string-array" data={data} onChange={() => {}} header={header} />;
  const { rerender } = render(table(saved));
  const row = within(screen.getByText("추가").closest("tr") as HTMLElement);
  fireEvent.change(row.getByRole("textbox"), { target: { value: "101" } });
  fireEvent.click(screen.getByText("추가"));
  expect(screen.getAllByText("삭제")).toHaveLength(saved.length + 1);
  rerender(table([])); // 다시 읽는 동안
  rerender(table([...saved]));
  expect(screen.getAllByText("삭제")).toHaveLength(saved.length);
});

test("새 줄의 입력 칸은 열 이름으로 읽힌다", () => {
  render(<Table type="string-array" data={["101"]} header={[{ text: "강의실", key: "0", type: "text" }, { text: "수정", type: "rowEdit" }]} />);
  expect(screen.getByRole("textbox", { name: "강의실" })).toBeTruthy();
});
