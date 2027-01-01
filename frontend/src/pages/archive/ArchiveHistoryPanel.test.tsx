import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import Popup from "components/popup/Popup";
import Select from "components/select/Select";
import ArchiveHistoryPanel, { undoChanges } from "./ArchiveHistoryPanel";

const mockSearch = jest.fn();
jest.mock("hooks/useDatabase", () => ({ __esModule: true, default: () => ({ C: (...args: any[]) => mockSearch(...args) }) }));
jest.mock("hooks/useAPIv2", () => ({ __esModule: true, default: () => ({}), ALERT_ERROR: jest.fn() }));

const fields = [{ label: "내용", type: "input" as const }];
const students = [
  { _id: "a1", registration: "g1", userName: "김학생" },
  { _id: "a2", registration: "g2", userName: "이학생" },
];
const history = [
  { _id: "h2", archive: "a2", by: "t1", byName: "박교사", via: "excel", createdAt: "2026-12-26T01:00:00.000Z", entries: [{ kind: "remove", rowId: "r9", values: { 내용: "지운 글" } }] },
  {
    _id: "h1",
    archive: "a1",
    by: "t2",
    byName: "이교사",
    via: "",
    createdAt: "2026-12-26T00:00:00.000Z",
    entries: [
      { kind: "edit", rowId: "r1", field: "내용", before: "옛 글", after: "새 글" },
      { kind: "edit", rowId: "r1", field: "없앤 칸", before: "1", after: "2" },
    ],
  },
];

test("누가 무엇을 고쳤는지 보이고, 옛 값으로 되돌리거나 지운 줄을 되살린다", async () => {
  mockSearch.mockResolvedValue({ history, more: false });
  const onUndo = jest.fn(() => Promise.resolve(true));
  render(<ArchiveHistoryPanel label="봉사" fields={fields} students={students} row={null} base={[{ _id: "a1", _rowId: "r1", 내용: "새 글" }]} onAllRows={jest.fn()} onClose={jest.fn()} onUndo={onUndo} />);
  expect(await screen.findByText("김학생 · 내용")).toBeTruthy();
  expect(mockSearch.mock.calls[0][0].data).toEqual({ registrations: ["g1", "g2"], label: "봉사" });
  expect(screen.getByText("박교사")).toBeTruthy();

  // 양식에서 없앤 칸은 되돌릴 곳이 없다.
  expect(screen.getAllByRole("button", { name: "되돌리기" })).toHaveLength(1);
  await act(async () => void fireEvent.click(screen.getByRole("button", { name: "되돌리기" })));
  expect(onUndo).toHaveBeenCalledWith("a1", { edited: [{ rowId: "r1", base: { 내용: "새 글" }, values: { 내용: "옛 글" } }], added: [], removed: [] });
  await act(async () => void fireEvent.click(screen.getByRole("button", { name: "되살리기" })));
  expect(onUndo).toHaveBeenLastCalledWith("a2", { edited: [], added: [{ rowId: "r9", values: { 내용: "지운 글" } }], removed: [] });
});

test("줄 하나의 이력만 묻고, Escape로 닫는다", async () => {
  mockSearch.mockResolvedValue({ history: [], more: false });
  const onClose = jest.fn();
  render(
    <ArchiveHistoryPanel label="봉사" fields={fields} students={students} row={{ archive: "a2", rowId: "r1", name: "이학생" }} base={[]} onAllRows={jest.fn()} onClose={onClose} onUndo={jest.fn()} />
  );
  await screen.findByText("이력이 없습니다");
  // 기록 화면이 이 표시를 보고 이력 너비만큼 비켜 서, 저장 단추를 덮지 않는다(archive.module.scss).
  expect(screen.getByRole("complementary").hasAttribute("data-archive-history")).toBe(true);
  await waitFor(() => expect(mockSearch.mock.calls[0][0].data).toEqual({ registrations: ["g2"], label: "봉사", rowId: "r1" }));
  fireEvent.keyDown(window, { key: "Escape" });
  expect(onClose).toHaveBeenCalled();
});

test("위에 펼친 학기 목록이나 창이 있으면 Escape는 그것만 닫는다", async () => {
  mockSearch.mockResolvedValue({ history: [], more: false });
  const onClose = jest.fn();
  const closePopup = jest.fn();
  const panel = <ArchiveHistoryPanel label="봉사" fields={fields} students={students} row={null} base={[]} onAllRows={jest.fn()} onClose={onClose} onUndo={jest.fn()} />;
  const { rerender } = render(<>{panel}<Select ariaLabel="학기" options={[{ text: "1학기", value: "1" }, { text: "2학기", value: "2" }]} /></>);
  await screen.findByText("이력이 없습니다");
  const season = screen.getByRole("button", { name: "학기: 1학기" });
  fireEvent.click(season);
  fireEvent.keyDown(season, { key: "Escape" });
  expect(screen.queryByRole("listbox")).toBeNull();
  expect(onClose).not.toHaveBeenCalled();

  rerender(<>{panel}<Popup title="고치기" setState={closePopup}><p>내용</p></Popup></>);
  fireEvent.keyDown(window, { key: "Escape" });
  expect(closePopup).toHaveBeenCalledTimes(1);
  expect(onClose).not.toHaveBeenCalled();
});

test("더한 줄, 없앤 칸, 지금 없는 줄은 되돌리지 않고, 되살릴 때 없앤 칸을 빼고 보낸다", () => {
  const rows = [{ _id: "a1", _rowId: "r1", 내용: "새 글", 날짜: "3/1" }];
  const labels = ["내용", "날짜"];
  const edit = { kind: "edit" as const, rowId: "r1", field: "내용", before: "옛 글", after: "새 글" };
  expect(undoChanges({ kind: "add", rowId: "r1", values: {} }, rows, labels)).toBeNull();
  expect(undoChanges(edit, [], labels)).toBeNull();
  expect(undoChanges({ ...edit, field: "없앤 칸" }, rows, labels)).toBeNull();
  expect(undoChanges(edit, rows, labels)?.edited).toEqual([{ rowId: "r1", base: { 내용: "새 글", 날짜: "3/1" }, values: { 내용: "옛 글" } }]);
  expect(undoChanges({ kind: "remove", rowId: "r9", values: { 내용: "글", "없앤 칸": "1" } }, rows, labels)?.added).toEqual([{ rowId: "r9", values: { 내용: "글" } }]);
});
