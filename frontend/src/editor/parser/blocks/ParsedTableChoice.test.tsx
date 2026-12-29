/** 표의 선택 칸과 체크박스 칸: 고르지 않은 것이 고른 것처럼 보이지 않고, 볼 때도 고른 것이 보인다 */
import { fireEvent, render, screen } from "@testing-library/react";
import EditorParser from "editor/EditorParser";

jest.mock("hooks/useAPIv2", () => ({ __esModule: true, default: () => ({}), ALERT_ERROR: jest.fn() }));
jest.mock("contexts/authContext", () => ({ useAuth: () => ({ currentSchool: {} }) }));
jest.mock("components/drive/attach/DriveAttach", () => ({ __esModule: true, default: () => null }));
jest.mock("./ParsedChartBlock", () => ({ __esModule: true, default: () => null }));
jest.mock("pages/boards/altBoard/FilePreviewModal", () => ({ __esModule: true, default: () => null }));

const options = [{ id: "1", text: "출석", value: "att" }, { id: "2", text: "결석", value: "abs" }];
const form = (cell: object) => ({ data: [{ type: "table", data: { columns: [1], table: [[{ id: "c1", ...cell }]] } }] });
const show = (cell: object, props: object) => {
  const all: any = { type: "archive", auth: "edit", data: form(cell), ...props };
  return render(<EditorParser {...all} />);
};

test("고르지 않은 선택 칸은 비어 있고, 고르면 값이 담기며, 다시 비울 수 있다", () => {
  const values: any = {};
  show({ type: "select", options }, { defaultValues: values, onChange: (next: any) => Object.assign(values, { now: next.c1 }) });
  const select = screen.getByRole("combobox") as HTMLSelectElement;
  expect(select.value).toBe("");
  fireEvent.change(select, { target: { value: "att" } });
  fireEvent.input(select);
  expect(values.now).toBe("att");
  fireEvent.change(select, { target: { value: "" } });
  fireEvent.input(select);
  expect(values.now).toBeUndefined();
});

test("볼 때는 고른 항목의 글이 보이고, 고르지 않았으면 비어 있다", () => {
  const { container, unmount } = show({ type: "select", options }, { auth: "view", defaultValues: { c1: "abs" } });
  expect(container.textContent).toBe("결석");
  unmount();
  expect(show({ type: "select", options }, { auth: "view", defaultValues: {} }).container.textContent).toBe("");
});

test("체크한 칸은 볼 때도 보인다. 시간표의 빈 시간에는 상자를 그리지 않는다", () => {
  const { unmount } = show({ type: "checkbox" }, { auth: "view", defaultValues: { c1: { label: "동의" } } });
  expect(screen.getByRole("checkbox")).toBeChecked();
  expect(screen.getByRole("checkbox")).toBeDisabled();
  unmount();
  show({ type: "checkbox" }, { auth: "view", type: "timetable" });
  expect(screen.queryByRole("checkbox")).toBeNull();
});
