/** 기록 화면 네 곳이 고친 칸만 보내고, 함께 저장된 다른 선생님의 글을 화면에 보이는지 */
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import ObjectView from "./tab/ObjectView";
import ArrayView from "./tab/ArrayView";
import MyObjectView from "../archiveViewer/tab/ObjectView";
import MyArrayView from "../archiveViewer/tab/ArrayView";

let mockPid = "종합의견";
const mockRead = jest.fn();
const mockUpdate = jest.fn();
const mockApi = {
  ArchiveAPI: { RArchiveByRegistration: (...args: any[]) => mockRead(...args), UArchiveByRegistration: (...args: any[]) => mockUpdate(...args) },
  FileAPI: {},
};
jest.mock("hooks/useAPIv2", () => ({ __esModule: true, default: () => mockApi, ALERT_ERROR: jest.fn() }));
jest.mock("react-router-dom", () => ({ ...jest.requireActual("react-router-dom"), useParams: () => ({ pid: mockPid }) }), { virtual: true });
jest.mock("hooks/useLeaveGuard", () => ({ __esModule: true, default: () => undefined }));
jest.mock("hooks/useRegisterAlterArchive", () => ({ __esModule: true, default: () => undefined }));
jest.mock("layout/navbar/alterUi/alterRefresh", () => ({ onAlterRefresh: () => () => undefined }));
jest.mock("./useArchiveBulkLock", () => ({
  ArchiveBulkLockBanner: () => null,
  useArchiveBulkLockStatus: () => ({ blocked: false }),
  useArchiveExcelBulkLock: () => ({ finishSave: () => Promise.resolve(), acquire: jest.fn(), holdForSave: jest.fn(), onPopupClosed: jest.fn() }),
}));
jest.mock("./useArchivePresence", () => ({ __esModule: true, default: () => ({ people: [], editors: new Map(), focusCell: () => undefined }) }));
jest.mock("./tab/ExcelPopup", () => ({ __esModule: true, default: () => null }));
const mockField = (label: string) => ({ label, type: "input" });
const mockAuth = {
  currentUser: { _id: "u1", auth: "admin" },
  currentSchool: {
    _id: "s1",
    formArchive: [
      { label: "종합의견", dataType: "object", authManager: "viewAndEdit", authTeacher: "viewAndEditStudents", fields: [mockField("1학기"), mockField("2학기")] },
      { label: "봉사", dataType: "array", authManager: "viewAndEdit", authTeacher: "viewAndEditStudents", fields: [mockField("날짜"), { ...mockField("내용"), maxBytes: 30 }] },
    ],
  },
  currentRegistration: { _id: "reg1" },
};
jest.mock("contexts/authContext", () => ({ useAuth: () => mockAuth }));
jest.mock("contexts/themeContext", () => ({ useTheme: () => ({ designStyle: "classic" }) }));

const students = [{ _id: "reg1", user: "st1", userId: "s001", userName: "김학생", grade: "1" }];
const section = (value: any) => ({ archive: { _id: "a1", data: { [mockPid]: value } } });
const sent = () => mockUpdate.mock.calls[0][0].data;
/** 저장 단추. 저장할 것이 있을 때만 눌린다. */
const saveButton = () => screen.getByRole("button", { name: /^저장( \d+)?$/ });
const type = (from: string, to: string) => fireEvent.change(screen.getByDisplayValue(from), { target: { value: to } });

beforeEach(() => {
  mockRead.mockReset();
  mockUpdate.mockReset();
});

const screens = (Manager: any, Mine: any): [string, () => JSX.Element][] => [
  ["관리 화면", () => <Manager pid={mockPid} registrationList={students} />],
  ["본인 화면", () => <Mine editable />],
];

describe.each(screens(ObjectView, MyObjectView))("한 줄 기록 · %s", (_name, view) => {
  test("고친 칸만 보내고, 다른 칸에 함께 저장된 글을 보인다", async () => {
    mockPid = "종합의견";
    mockRead.mockResolvedValue(section({ "1학기": "처음", "2학기": "" }));
    mockUpdate.mockResolvedValue(section({ "1학기": "내 글", "2학기": "이교사 글" }));
    render(view());
    await screen.findByDisplayValue("처음");
    type("처음", "내 글");
    fireEvent.click(saveButton());
    await screen.findByDisplayValue("이교사 글");
    expect(sent()).toEqual({
      label: "종합의견",
      registration: "reg1",
      changes: { edited: [{ base: { "1학기": "처음" }, values: { "1학기": "내 글" } }], added: [], removed: [] },
    });
    expect(screen.getByDisplayValue("내 글")).toBeTruthy();
    expect(saveButton()).toBeDisabled();
  });

  test("저장하지 못하면 쓰던 글이 남고 다시 저장할 수 있다", async () => {
    mockPid = "종합의견";
    mockRead.mockResolvedValue(section({ "1학기": "처음" }));
    mockUpdate.mockRejectedValue({ response: { status: 503, data: { message: "ARCHIVE_SAVE_BUSY" } } });
    render(view());
    await screen.findByDisplayValue("처음");
    type("처음", "내 글");
    fireEvent.click(saveButton());
    await screen.findByText("저장되지 않은 항목이 있습니다.");
    expect(screen.getByDisplayValue("내 글")).toBeTruthy();
    expect(saveButton()).toBeEnabled();
  });
});

describe.each(screens(ArrayView, MyArrayView))("여러 줄 기록 · %s", (_name, view) => {
  test("고친 줄의 고친 칸만 보내고, 다른 사람이 더한 줄을 보인다", async () => {
    mockPid = "봉사";
    const row = (_rowId: string, 내용: string) => ({ _rowId, 날짜: "3/1", 내용 });
    mockRead.mockResolvedValue(section([row("row-0001", "첫째"), row("row-0002", "둘째")]));
    mockUpdate.mockResolvedValue(section([row("row-0001", "첫째"), row("row-0002", "둘째 고침"), row("row-0003", "이교사 줄")]));
    render(view());
    await screen.findByDisplayValue("둘째");
    type("둘째", "둘째 고침");
    fireEvent.click(saveButton());
    await screen.findByDisplayValue("이교사 줄");
    expect(sent().changes).toEqual({
      edited: [{ rowId: "row-0002", base: { 날짜: "3/1", 내용: "둘째" }, values: { 내용: "둘째 고침" } }],
      added: [],
      removed: [],
    });
  });

  test("줄을 지우면 그 줄만 지워 보내고, 저장하는 동안 더 쓴 글이 남는다", async () => {
    mockPid = "봉사";
    const row = (_rowId: string, 내용: string) => ({ _rowId, 날짜: "3/1", 내용 });
    mockRead.mockResolvedValue(section([row("row-0001", "첫째"), row("row-0002", "둘째")]));
    let finish: any;
    mockUpdate.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    jest.spyOn(window, "confirm").mockReturnValue(true);
    render(view());
    await screen.findByDisplayValue("첫째");
    fireEvent.click(screen.getAllByRole("button", { name: "삭제" })[0]);
    await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));
    expect(sent().changes).toEqual({ edited: [], added: [], removed: [{ rowId: "row-0001", base: { 날짜: "3/1", 내용: "첫째" } }] });
    type("둘째", "둘째 더 씀");
    await act(async () => finish(section([row("row-0002", "둘째")])));
    expect(await screen.findByDisplayValue("둘째 더 씀")).toBeTruthy();
    expect(screen.queryByDisplayValue("첫째")).toBeNull();
    expect(saveButton()).toHaveTextContent("저장 1");
  });

  test("최대 바이트를 넘으면 글은 남고 저장만 막힌다", async () => {
    mockPid = "봉사";
    mockRead.mockResolvedValue(section([{ _rowId: "row-0001", 날짜: "3/1", 내용: "첫째" }]));
    render(view());
    await screen.findByDisplayValue("첫째");
    type("첫째", "가나다라마바사아자차카");
    expect(screen.getByText("33 / 30")).toBeTruthy();
    expect(saveButton()).toBeDisabled();
    type("가나다라마바사아자차카", "가나다라마바사아자차");
    expect(saveButton()).toBeEnabled();
  });

  test("새 줄을 더하면 바로 저장한다", async () => {
    mockPid = "봉사";
    mockRead.mockResolvedValue(section([]));
    mockUpdate.mockResolvedValue(section([{ _rowId: "row-0009", 날짜: "5/1", 내용: "" }]));
    render(view());
    const add = await screen.findByRole("button", { name: "추가" });
    expect(add).toBeDisabled();
    fireEvent.change(screen.getByRole("textbox", { name: "새 줄 날짜" }), { target: { value: "5/1" } });
    fireEvent.click(add);
    await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));
    expect(sent().changes).toMatchObject({ edited: [], added: [{ values: { 날짜: "5/1", 내용: null } }], removed: [] });
    expect(await screen.findByDisplayValue("5/1")).toBeTruthy();
    expect(screen.getByRole("textbox", { name: "새 줄 날짜" })).toHaveValue("");
  });
});
