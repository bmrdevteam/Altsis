import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { setSchoolTimeSetting } from "i18n/schoolTime";
import { NoteAPI } from "hooks/useNoteAPI";
import { DriveAPI } from "hooks/useDriveAPI";
import { TNote } from "types/note";
import NoteWall from "./NoteWall";
import { columnsIn, inColumns } from "./noteColumns";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let mockIsParent = false;
jest.mock("contexts/authContext", () => ({
  useAuthMaybe: () => ({ currentSchool: { academyFeatures: { driveEnabled: true } } }),
  useAuth: () => ({ currentUser: { _id: "u1", isParent: mockIsParent } }),
}));
jest.mock("pages/boards/altBoard/FilePreviewModal", () => () => null);
jest.mock("hooks/useNoteAPI", () => ({
  NoteAPI: Object.fromEntries(["RNotes", "CNote", "UNote", "UCompleteNote", "UReopenNote", "DNote"].map((name) => [name, jest.fn()])),
}));
jest.mock("hooks/useDriveAPI", () => ({ DriveAPI: Object.fromEntries(["CFolder", "CFile", "RThumbs", "RSignedUrl", "UThumb", "UTrash"].map((name) => [name, jest.fn()])) }));
const api = NoteAPI as unknown as Record<string, jest.Mock>;
const drive = DriveAPI as unknown as Record<string, jest.Mock>;

const file = (id: string, name: string) => ({ id, name, space: "me", parent: "f1", kind: "file", size: 10, version: "v1" });
const memo = (id: string, text: string, over = {}): TNote => ({ id, kind: "memo", text, at: null, completed: false, files: [], ...over }) as TNote;
const settle = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 0))));
const open = async (notes: TNote[], width = 1067) => {
  jest.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(width);
  api.RNotes.mockResolvedValue(notes);
  render(<NoteWall />);
  await settle();
};
const click = async (name: string | RegExp) => {
  fireEvent.click(screen.getByRole("button", { name }));
  await settle();
};
const type = (text: string) => fireEvent.change(screen.getByRole("textbox"), { target: { value: text } });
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

afterEach(() => {
  setSchoolTimeSetting(null);
  jest.restoreAllMocks();
});

const AT = "2027-03-02T00:30:00.000Z";
const NOTES = [memo("r1", "버스", { kind: "reminder", at: AT }), memo("1", "하나"), memo("2", "둘")];
const shown = () => screen.queryAllByTitle("고치기").map(({ textContent }) => textContent);

test("위 칸을 누르면 바로 쓰고, 저장하면 칸으로 돌아온다", async () => {
  await open([]);
  await click("메모 쓰기");
  type("열쇠는 서랍");
  await click("저장");
  expect(api.CNote).toHaveBeenCalledWith({ text: "열쇠는 서랍", at: null, files: [] });
  expect(screen.getByRole("button", { name: "메모 쓰기" })).toBeInTheDocument();
});

test("칸의 「알림」은 알림을 켠 채로, 「첨부」는 파일 고르기부터 연다", async () => {
  await open([]);
  fireEvent.click(screen.getAllByRole("button", { name: "알림" })[0]);
  await settle();
  expect(screen.getByLabelText("날짜")).not.toHaveValue("");
  await click("닫기");
  const pick = jest.spyOn(HTMLInputElement.prototype, "click").mockImplementation(() => {});
  await click("첨부");
  expect(pick).toHaveBeenCalledTimes(1);
});

test("메모와 알림을 골라 본다", async () => {
  await open(NOTES);
  expect(shown()).toEqual(["버스", "하나", "둘"]);
  const views = within(screen.getByRole("group", { name: "메모" }));
  fireEvent.click(views.getByRole("button", { name: "메모" }));
  expect(shown()).toEqual(["하나", "둘"]);
  fireEvent.click(views.getByRole("button", { name: "알림" }));
  expect(shown()).toEqual(["버스"]);
  expect(api.RNotes).toHaveBeenCalledTimes(1);
});

test("「메모」를 보다가 알림을 켜서 저장하면 「전체」로 간다", async () => {
  await open(NOTES);
  const views = within(screen.getByRole("group", { name: "메모" }));
  fireEvent.click(views.getByRole("button", { name: "메모" }));
  fireEvent.click(screen.getAllByRole("button", { name: "알림" })[0]);
  await settle();
  type("새 알림");
  await click("저장");
  expect(views.getByRole("button", { name: "전체" })).toHaveAttribute("aria-pressed", "true");
});

test("끝낸 것에는 쓰는 칸이 없고 되돌릴 수 있다", async () => {
  await open([memo("1", "하나", { completed: true })]);
  await click("끝낸 것");
  expect(api.RNotes).toHaveBeenLastCalledWith(true);
  expect(screen.queryByRole("button", { name: "메모 쓰기" })).toBeNull();
  await click("되돌리기");
  expect(api.UReopenNote).toHaveBeenCalled();
  expect(screen.getByText("끝낸 메모가 없어요")).toBeInTheDocument();
});

test("넓으면 누른 자리에서, 휴대폰에서는 위 칸에서 고친다", async () => {
  await open(NOTES);
  await click("하나");
  expect(screen.getByRole("textbox").closest("li")).not.toBeNull();
  expect(shown()).toEqual(["버스", "둘"]);
  cleanup();
  await open(NOTES, 358);
  await click("하나");
  expect(screen.getByRole("textbox")).toHaveValue("하나");
  expect(screen.getByRole("textbox").closest("li")).toBeNull();
});

test("짧은 첫 줄만 굵게 한다. 글이 없으면 파일 이름이다", async () => {
  const long = "가".repeat(41);
  await open([memo("1", "제목\n나머지"), memo("2", long), memo("3", "", { files: [file("a", "명단.xlsx")] })]);
  const bold = screen.queryAllByTitle("고치기").map((card) => card.querySelector("b")?.textContent);
  expect(bold.sort()).toEqual(["명단.xlsx", "제목", undefined]);
  expect(screen.getByText(long)).toBeInTheDocument();
});

test("열은 너비대로 나누고, 메모지는 가장 짧은 열에 붙는다", () => {
  expect([358, 521, 700, 1067, 4000].map(columnsIn)).toEqual([2, 2, 2, 4, 6]);
  const notes = [memo("1", "가\n".repeat(7)), memo("2", "나"), memo("3", "다"), memo("4", "라"), memo("5", "마")];
  expect(inColumns(notes, 2).map((column) => column.map(({ id }) => id))).toEqual([["1", "5"], ["2", "3", "4"]]);
});
