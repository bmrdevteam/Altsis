import { act, fireEvent, render, screen } from "@testing-library/react";
import { setSchoolTimeSetting } from "i18n/schoolTime";
import { NoteAPI } from "hooks/useNoteAPI";
import { DriveAPI } from "hooks/useDriveAPI";
import { TNote } from "types/note";
import { emitRemindersChanged } from "utils/notificationEvents";
import NoteBoard from "./NoteBoard";
import NoteWriteButton from "./NoteWriteButton";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let mockIsParent = false;
jest.mock("contexts/authContext", () => ({
  useAuthMaybe: () => ({ currentSchool: { academyFeatures: { driveEnabled: true } } }),
  useAuth: () => ({ currentUser: { _id: "u1", isParent: mockIsParent } }),
}));
jest.mock("pages/boards/altBoard/FilePreviewModal", () => ({ file }: { file: { originalName: string } }) => <p>미리보기 {file.originalName}</p>);
jest.mock("hooks/useNoteAPI", () => ({
  NoteAPI: Object.fromEntries(["RNotes", "CNote", "UNote", "UCompleteNote", "UReopenNote", "DNote"].map((name) => [name, jest.fn()])),
}));
jest.mock("hooks/useDriveAPI", () => ({ DriveAPI: Object.fromEntries(["CFolder", "CFile", "RThumbs", "RSignedUrl", "UThumb", "UTrash"].map((name) => [name, jest.fn()])) }));
const api = NoteAPI as unknown as Record<string, jest.Mock>;
const drive = DriveAPI as unknown as Record<string, jest.Mock>;

const file = (id: string, name: string) => ({ id, name, space: "me", parent: "f1", kind: "file", size: 10, version: "v1" });
const memo = (id: string, text: string, over = {}): TNote => ({ id, kind: "memo", text, at: null, completed: false, files: [], ...over }) as TNote;
const settle = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 0))));
const open = async (notes: TNote[], props = {}) => {
  api.RNotes.mockResolvedValue(notes);
  render(<NoteBoard source="test" head={(write) => <NoteWriteButton onClick={write} />} {...props} />);
  await settle();
};
const click = async (name: string | RegExp) => {
  fireEvent.click(screen.getByRole("button", { name }));
  await settle();
};
const type = (text: string) => fireEvent.change(screen.getByRole("textbox"), { target: { value: text } });
const attach = async (...files: File[]) => {
  fireEvent.change(screen.getByTestId("note-file-input"), { target: { files } });
  await settle();
};

beforeEach(() => {
  jest.resetAllMocks();
  mockIsParent = false;
  setSchoolTimeSetting({ timezone: "Asia/Seoul" });
  Object.values({ ...api, ...drive }).forEach((mock) => mock.mockResolvedValue({}));
  drive.CFolder.mockResolvedValue({ id: "f1" });
  drive.CFile.mockImplementation(async (_to, sent: File) => ({ item: file(`d-${sent.name}`, sent.name) }));
  window.alert = jest.fn();
  window.confirm = jest.fn(() => true);
  jest.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => setSchoolTimeSetting(null));

test("글만 쓰면 알림 없는 메모로 저장하고 칸을 닫는다", async () => {
  await open([]);
  expect(screen.getByText("메모가 없어요")).toBeInTheDocument();
  await click("쓰기");
  expect(screen.getByRole("button", { name: "저장" })).toBeDisabled();
  type("열쇠는 서랍 ");
  await click("저장");
  expect(api.CNote).toHaveBeenCalledWith({ text: "열쇠는 서랍", at: null, files: [] });
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(api.RNotes).toHaveBeenCalledTimes(2);
});

test("「알림」을 켜면 날짜와 시각이 나오고 그 순간을 보낸다", async () => {
  await open([]);
  await click("쓰기");
  type("버스");
  await click("알림");
  fireEvent.change(screen.getByLabelText("날짜"), { target: { value: "2027-03-02" } });
  fireEvent.change(screen.getByLabelText("시각"), { target: { value: "09:30" } });
  await click("저장");
  expect(api.CNote.mock.calls[0][0].at).toBe("2027-03-02T00:30:00.000Z");
});

test("시각을 건드리지 않고 고치면 초까지 그대로 보낸다", async () => {
  const at = "2027-03-02T00:30:15.123Z";
  await open([memo("r1", "버스", { kind: "reminder", at })]);
  await click("버스");
  type("버스 인원");
  await click("저장");
  expect(api.UNote).toHaveBeenCalledWith(expect.objectContaining({ kind: "reminder", id: "r1" }), { text: "버스 인원", at, files: [] });
});

test("고치려고 열면 커서가 글 끝에 있다", async () => {
  await open([memo("1", "열쇠는 서랍")]);
  await click("열쇠는 서랍");
  const body = screen.getByRole("textbox") as HTMLTextAreaElement;
  expect(body).toHaveFocus();
  expect([body.selectionStart, body.selectionEnd]).toEqual([6, 6]);
});

test("네모를 누르면 끝내고 사라진다. 실패하면 남는다", async () => {
  await open([memo("1", "하나"), memo("2", "둘")]);
  await click("하나 끝내기");
  expect(api.UCompleteNote).toHaveBeenCalledWith(expect.objectContaining({ id: "1" }));
  expect(screen.queryByText("하나")).toBeNull();
  api.UCompleteNote.mockRejectedValue(new Error("x"));
  await click("둘 끝내기");
  expect(screen.getByText("둘")).toBeInTheDocument();
  expect(window.alert).toHaveBeenCalled();
});

test("파일은 저장할 때 「메모」 폴더에 올린다", async () => {
  await open([]);
  await click("쓰기");
  await attach(new File(["1"], "명단.xlsx"));
  expect(drive.CFile).not.toHaveBeenCalled();
  await click("저장");
  expect(drive.CFolder).toHaveBeenCalledWith({ space: "me", parent: null }, "메모", true);
  expect(drive.CFile).toHaveBeenCalledWith({ space: "me", parent: "f1" }, expect.any(File), { keepBoth: true });
  expect(api.CNote).toHaveBeenCalledWith({ text: "", at: null, files: ["d-명단.xlsx"] });
  expect(drive.UTrash).not.toHaveBeenCalled();
});

test("둘째 파일에서 막히면 쓰던 것이 남고, 다시 저장할 때 올린 것은 또 올리지 않는다", async () => {
  await open([]);
  await click("쓰기");
  type("글");
  await attach(new File(["1"], "a.txt"), new File(["2"], "b.txt"));
  drive.CFile.mockImplementationOnce(async () => ({ item: file("d-a", "a.txt") })).mockRejectedValueOnce(new Error("full"));
  await click("저장");
  expect(window.alert).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("textbox")).toHaveValue("글");
  await click("저장");
  expect(drive.CFile.mock.calls.map(([, sent]) => sent.name)).toEqual(["a.txt", "b.txt", "b.txt"]);
  expect(api.CNote).toHaveBeenCalledWith({ text: "글", at: null, files: ["d-a", "d-b.txt"] });
});

test("저장하지 않고 닫을 때 묻고, 올려 둔 파일은 치운다", async () => {
  await open([]);
  await click("쓰기");
  await attach(new File(["1"], "a.txt"));
  api.CNote.mockRejectedValueOnce(new Error("x"));
  await click("저장");
  (window.confirm as jest.Mock).mockReturnValueOnce(false);
  await click("닫기");
  expect(screen.getByRole("textbox")).toBeInTheDocument();
  await click("닫기");
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(drive.UTrash).toHaveBeenCalledWith(["d-a.txt"]);
});

test("바꾼 것이 없으면 묻지 않고 닫는다", async () => {
  await open([memo("1", "하나")]);
  await click("하나");
  await click("닫기");
  expect(window.confirm).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "하나" })).toBeInTheDocument();
});

test("학부모에게는 「첨부」가 없고, 고칠 때 붙인 파일을 건드리지 않는다", async () => {
  mockIsParent = true;
  await open([memo("1", "하나")]);
  await click("하나");
  expect(screen.queryByRole("button", { name: "첨부" })).toBeNull();
  type("둘");
  await click("저장");
  expect(api.UNote.mock.calls[0][1]).toEqual({ text: "둘", at: null });
});

test("붙인 파일은 누르면 미리 본다", async () => {
  await open([memo("1", "하나", { files: [file("a", "명단.xlsx")] })]);
  await click("명단.xlsx");
  expect(screen.getByText("미리보기 명단.xlsx")).toBeInTheDocument();
});

test("한 줄씩 볼 때는 앞의 몇 개만 첫 줄로 보이고, 누르면 고치고 네모로 끝낸다", async () => {
  await open([memo("1", "하나\n둘째 줄", { files: [file("a", "명단.xlsx")] }), memo("2", "둘"), memo("3", "셋")], { rows: 2 });
  expect(screen.getAllByRole("listitem").map(({ textContent }) => textContent)).toEqual(["하나", "둘"]);
  await click("둘 끝내기");
  expect(screen.getAllByRole("listitem").map(({ textContent }) => textContent)).toEqual(["하나", "셋"]);
  await click("하나");
  expect(screen.getByRole("textbox")).toHaveValue("하나\n둘째 줄");
});

test("끝낸 것은 되돌리거나 지운다", async () => {
  await open([memo("1", "하나", { completed: true }), memo("2", "둘", { completed: true })], { isDone: true });
  expect(api.RNotes).toHaveBeenCalledWith(true);
  fireEvent.click(screen.getAllByRole("button", { name: "되돌리기" })[0]);
  await settle();
  expect(api.UReopenNote).toHaveBeenCalled();
  await click("둘 지우기");
  expect(api.DNote).toHaveBeenCalled();
});

test("다른 자리에서 바꾸면 다시 읽고, 못 읽으면 그렇게 적는다", async () => {
  api.RNotes.mockRejectedValue(new Error("x"));
  render(<NoteBoard source="test" head={() => null} />);
  await settle();
  expect(screen.getByText("메모를 불러오지 못했어요")).toBeInTheDocument();
  api.RNotes.mockResolvedValue([memo("1", "하나")]);
  act(() => emitRemindersChanged("elsewhere"));
  await settle();
  expect(screen.getByText("하나")).toBeInTheDocument();
});
