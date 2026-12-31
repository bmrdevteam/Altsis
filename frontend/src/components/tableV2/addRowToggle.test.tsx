/** 새 줄의 스위치: 보이는 켜짐·꺼짐과 저장되는 값이 늘 같다(#3223 126묶음). */
import { fireEvent, render, screen, within } from "@testing-library/react";
import Table from "./Table";

it("줄을 더하고 나면 새 줄의 스위치는 처음 모양으로 돌아간다", () => {
  const change = jest.fn();
  render(
    <Table
      type="object-array"
      data={[]}
      onChange={change}
      header={[
        { text: "이름", key: "label", type: "text" },
        { text: "보내기", key: "send", type: "toggle", defaultOn: true },
        { text: "수정", type: "rowEdit" },
      ]}
    />
  );
  const row = () => within(screen.getByText("추가").closest("tr") as HTMLElement);
  const newRow = () => row().getByRole("checkbox") as HTMLInputElement;
  const add = (name: string) => {
    fireEvent.change(row().getByRole("textbox"), { target: { value: name } });
    fireEvent.click(screen.getByText("추가"));
  };
  expect(newRow().checked).toBe(true);
  fireEvent.click(newRow());
  expect(newRow().checked).toBe(false);
  add("첫째");
  expect(change.mock.calls[change.mock.calls.length - 1][0]).toMatchObject([{ label: "첫째", send: false }]);
  expect(newRow().checked).toBe(true);
  fireEvent.click(newRow());
  add("둘째");
  expect(change.mock.calls[change.mock.calls.length - 1][0]).toMatchObject([{ label: "첫째", send: false }, { label: "둘째", send: false }]);
});
