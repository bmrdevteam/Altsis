import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { ROW_KEY } from "../useArchiveRecords";
import ArchiveTable from "./ArchiveTable";

const mockUpload = jest.fn();
jest.mock("hooks/useAPIv2", () => ({
  __esModule: true,
  default: () => ({ FileAPI: { CUploadFileArchive: (...args: any[]) => mockUpload(...args) }, ArchiveAPI: {} }),
  ALERT_ERROR: jest.fn(),
}));

const fields = [
  { label: "내용", type: "input" as const },
  { label: "시간", type: "input-number" as const },
  { label: "구분", type: "select" as const, options: ["교내", "교외"] },
  { label: "확인서", type: "file" as const },
];
const row = (id: string, userName: string, values: object) => ({ _id: id, _rowId: "r1", [ROW_KEY]: `${id}:r1`, userName, ...values });
const rows = [row("a1", "김학생", { 내용: "청소", 시간: "10" }), row("a2", "이학생", { 내용: "급식", 시간: "2", 확인서: { key: "k", originalName: "확인서.pdf" } })];
const students = [
  { _id: "a1", registration: "g1", userName: "김학생" },
  { _id: "a2", registration: "g2", userName: "이학생" },
];

const show = (props: Partial<React.ComponentProps<typeof ArchiveTable>> = {}) => {
  const calls = { onEdit: jest.fn(), onAdd: jest.fn(() => true), onRemove: jest.fn(), onHistory: jest.fn(), onSearch: jest.fn() };
  render(<ArchiveTable label="봉사" fields={fields} rows={rows} base={rows} students={students} lead="name" editable search="" {...calls} {...props} />);
  return calls;
};
const names = () => screen.getAllByRole("row").slice(2).map((one) => within(one).getAllByRole("cell")[0].textContent);

beforeEach(() => {
  localStorage.clear();
  mockUpload.mockReset();
});

test("학생을 고르지 않으면 고른 학생 모두에게 더하고, 몇 명인지 단추에 보인다", () => {
  const { onAdd } = show();
  fireEvent.change(screen.getByRole("textbox", { name: "새 줄 내용" }), { target: { value: "숲 가꾸기" } });
  fireEvent.click(screen.getByRole("button", { name: "2명 추가" }));
  expect(onAdd).toHaveBeenCalledWith({ 내용: "숲 가꾸기" }, "");

  fireEvent.change(screen.getByRole("combobox", { name: "이름" }), { target: { value: "a2" } });
  fireEvent.change(screen.getByRole("textbox", { name: "새 줄 내용" }), { target: { value: "하천" } });
  fireEvent.click(screen.getByRole("button", { name: "추가" }));
  expect(onAdd).toHaveBeenLastCalledWith({ 내용: "하천" }, "a2");
});

test("파일을 올리면 칸에 넣고, 형식이 맞지 않으면 올리지 않는다", async () => {
  const { onEdit } = show();
  const uploaded = { key: "new", originalName: "새 확인서.pdf" };
  mockUpload.mockResolvedValue(uploaded);
  const alerted = jest.spyOn(window, "alert").mockImplementation(() => undefined);
  const cell = screen.getByRole("button", { name: "김학생 확인서" }).parentElement!;
  const drop = (type: string) => fireEvent.drop(cell, { dataTransfer: { files: [new File(["x"], "f", { type })] } });
  drop("text/html");
  await waitFor(() => expect(alerted).toHaveBeenCalledTimes(1));
  expect(mockUpload).not.toHaveBeenCalled();
  drop("application/pdf");
  await waitFor(() => expect(onEdit).toHaveBeenCalledWith("a1:r1", "확인서", uploaded));

  fireEvent.click(screen.getByRole("button", { name: "확인서.pdf 제거" }));
  expect(onEdit).toHaveBeenLastCalledWith("a2:r1", "확인서", undefined);
});

test("열 이름을 누르면 수의 크기로 차례가 바뀌고, 다시 누르면 거꾸로 선다", () => {
  show();
  const time = screen.getByRole("button", { name: "시간" });
  fireEvent.click(time);
  expect(names()).toEqual(["이학생", "김학생"]);
  fireEvent.click(time);
  expect(names()).toEqual(["김학생", "이학생"]);
});

test("열 너비를 바꾸면 이 기기에 남는다", () => {
  show();
  const handle = screen.getByRole("separator", { name: "내용 너비" });
  const before = Number(handle.getAttribute("aria-valuenow"));
  fireEvent.keyDown(handle, { key: "ArrowRight" });
  expect(Number(handle.getAttribute("aria-valuenow"))).toBe(before + 12);
  expect(JSON.parse(localStorage.getItem("archive.봉사.widths")!)).toEqual({ 내용: before + 12 });
});

test("손잡이를 두 번 누르면 새 줄에 적고 있는 글까지 재어 맞춘다", () => {
  show();
  const handle = screen.getByRole("separator", { name: "내용 너비" });
  fireEvent.doubleClick(handle);
  const saved = Number(handle.getAttribute("aria-valuenow"));
  fireEvent.change(screen.getByRole("textbox", { name: "새 줄 내용" }), { target: { value: "마을 도서관에서 책을 정리했어요" } });
  fireEvent.doubleClick(handle);
  expect(Number(handle.getAttribute("aria-valuenow"))).toBeGreaterThan(saved);
});

test("고칠 수 없으면 글로만 보이고 더하기·지우기·이력이 없다", () => {
  show({ editable: false, onHistory: undefined });
  expect(screen.getByText("청소")).toBeTruthy();
  expect(screen.queryAllByRole("textbox")).toHaveLength(0);
  expect(screen.queryByRole("button", { name: "삭제" })).toBeNull();
  expect(screen.queryByRole("button", { name: "이력" })).toBeNull();
  expect(screen.getByRole("button", { name: "확인서.pdf" })).toBeTruthy();
});

test("다른 사람이 고치는 칸에 이름이 보이고, 줄의 이력을 연다", () => {
  const { onHistory } = show({ editors: new Map([["a1:r1", { 내용: { name: "박교사", tone: 0 } }]]) });
  expect(screen.getByText("박교사")).toBeTruthy();
  fireEvent.click(screen.getAllByRole("button", { name: "이력" })[0]);
  expect(onHistory).toHaveBeenCalledWith(rows[0]);
});
