import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { DriveAPI } from "hooks/useDriveAPI";
import DriveScreen from "./DriveScreen";
import { readPlace } from "./driveView";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

jest.mock("contexts/authContext", () => ({
  useAuth: () => ({ currentSchool: { _id: "s1" }, currentSeason: { _id: "t1" }, currentUser: { _id: "u1", academyId: "a1" } }),
}));
jest.mock("pages/boards/altBoard/FilePreviewModal", () => ({ file }: { file: { originalName: string } | null }) => (file ? <p>미리보기 {file.originalName}</p> : null));
jest.mock("hooks/useDriveAPI", () => {
  const names = ["RSpaces", "RSpace", "RItems", "RItem", "RSearch", "RTrash", "RSignedUrl", "CFolder", "CSameNames", "CFile", "CVersion", "UName", "UMove", "CCopy", "UTrash", "URestore", "DItem"];
  return { DriveAPI: Object.fromEntries(names.map((name) => [name, jest.fn()])) };
});
const api = DriveAPI as unknown as Record<string, jest.Mock>;

const ME = { id: "me", type: "user", name: "", canWrite: true, canManage: true };
const OPEN = { id: "b1", type: "board", name: "동아리", canWrite: true, canManage: false };
const READ = { id: "b2", type: "board", name: "공지", canWrite: false, canManage: false };
const file = (id: string, over = {}) => ({
  id, space: "me", parent: null, kind: "file", name: `${id}.xlsx`, ext: "xlsx", fileType: "sheet", size: 10, viewable: false,
  createdAt: "2026-12-01T00:00:00Z", createdByName: "이서연", modifiedAt: "2026-12-01T00:00:00Z", modifiedByName: "이서연", can: { change: true }, ...over,
});
const folder = (id: string, over = {}) => file(id, { kind: "folder", name: id, count: 2, size: undefined, ...over });
const inside = (space: object, items: object[]) => ({ space, path: [], items, nextCursor: null });
const ok = (ids: string[]) => Promise.resolve(ids.map((id) => ({ id, ok: true })));

let search = "";
const Watch = () => {
  search = decodeURIComponent(useLocation().search);
  return null;
};
const settle = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 0))));
const open = async (at = "/boards#materials") => {
  render(
    <MemoryRouter initialEntries={[at]}>
      <Watch />
      <DriveScreen received={(canSave) => <p>받은 파일 목록 {String(canSave)}</p>} />
    </MemoryRouter>,
  );
  await settle();
};
const click = (name: string | RegExp, role = "button", index = 0) => act(async () => void fireEvent.click(screen.getAllByRole(role, { name })[index]));
const menuOf = async (name: string) => {
  await click(`${name} 메뉴`);
  return screen.getAllByRole("menuitem").map(({ textContent }) => textContent);
};

beforeEach(() => {
  localStorage.clear();
  window.alert = jest.fn();
  window.confirm = jest.fn(() => true);
  window.matchMedia = jest.fn(() => ({ matches: false, addEventListener: jest.fn(), removeEventListener: jest.fn(), addListener: jest.fn(), removeListener: jest.fn() })) as never;
  api.RSpaces.mockResolvedValue({ me: ME, boards: [OPEN, READ] });
  api.RSpace.mockImplementation(async (id: string) => ({ ...(id === "me" ? ME : OPEN), used: 10, limit: 100, readers: id === "me" ? null : 24 }));
  api.RItems.mockResolvedValue(inside(ME, [folder("상담"), file("예산"), file("명단")]));
  ["UMove", "CCopy", "UTrash", "URestore"].forEach((name) => api[name].mockImplementation(ok));
});
afterEach(cleanup);

describe("메뉴는 할 수 있는 일만 보인다", () => {
  it("내 자료", async () => {
    await open();
    expect(await menuOf("예산.xlsx")).toEqual(["열기", "선택", "이름 바꾸기", "이동", "사본 만들기", "다운로드", "정보", "휴지통으로"]);
  });
  it("고칠 수 없는 보드 자료는 저장·링크만 있고, 만들기 단추가 없다", async () => {
    api.RItems.mockResolvedValue(inside(READ, [file("안내", { space: "b2", can: { change: false } })]));
    await open("/boards?drive=b2#materials");
    expect(screen.queryByRole("button", { name: /새로 만들기|업로드/ })).toBeNull();
    expect(await menuOf("안내.xlsx")).toEqual(["열기", "선택", "사본 만들기", "다운로드", "내 자료에 저장", "링크 복사", "정보"]);
    await click("내 자료에 저장", "menuitem");
    expect(api.CCopy).toHaveBeenCalledWith(["안내"], { space: "me", parent: null });
    expect(screen.getByText("내 자료에 저장했습니다")).toBeTruthy();
  });
  it("내 자료가 없는 사람(학부모)은 보드 자료부터 보이고 저장이 없다", async () => {
    api.RSpaces.mockResolvedValue({ me: null, boards: [READ] });
    api.RItems.mockResolvedValue(inside(READ, [file("안내", { space: "b2", can: { change: false } })]));
    await open();
    expect(screen.queryByRole("button", { name: "내 자료" })).toBeNull();
    await click("공지", "button", 1);
    expect(await menuOf("안내.xlsx")).toEqual(["열기", "선택", "다운로드", "링크 복사", "정보"]);
  });
});

describe("휴지통", () => {
  it("내 자료는 묻지 않고 넣고, 실행 취소로 되돌린다", async () => {
    await open();
    await click("예산.xlsx 선택", "checkbox");
    await click("명단.xlsx 선택", "checkbox");
    await click("휴지통으로");
    expect(window.confirm).not.toHaveBeenCalled();
    expect(api.UTrash).toHaveBeenCalledWith(["예산", "명단"]);
    await click("실행 취소");
    expect(api.URestore).toHaveBeenCalledWith(["예산", "명단"]);
  });
  it("보드 자료가 하나라도 섞이면 묻고, 아니라고 하면 하지 않는다", async () => {
    (window.confirm as jest.Mock).mockReturnValue(false);
    api.RItems.mockResolvedValue(inside(OPEN, [file("표", { space: "b1" })]));
    await open("/boards?drive=b1#materials");
    await menuOf("표.xlsx");
    await click("휴지통으로", "menuitem");
    expect(window.confirm).toHaveBeenCalledTimes(1);
    expect(api.UTrash).not.toHaveBeenCalled();
  });
  it("일부만 막히면 된 것은 되고 까닭을 알린다", async () => {
    api.UTrash.mockResolvedValue([{ id: "예산", ok: true }, { id: "명단", ok: false, message: "DRIVE_NAME_TAKEN" }]);
    await open();
    await click("예산.xlsx 선택", "checkbox");
    await click("명단.xlsx 선택", "checkbox");
    await click("휴지통으로");
    expect(window.alert).toHaveBeenCalledWith(expect.stringContaining("2개 중 1개"));
  });
});

describe("이동", () => {
  const pick = async (dialog: HTMLElement, name: string) => act(async () => void fireEvent.click(within(dialog).getByRole("button", { name })));
  it("보드에 둘 때는 몇 명이 보는지 알리고, 사본이 처음 답이다", async () => {
    await open();
    await menuOf("예산.xlsx");
    await click("이동", "menuitem");
    const dialog = screen.getByRole("dialog");
    expect((within(dialog).getByRole("button", { name: /공지.*업로드 권한 없음/ }) as HTMLButtonElement).disabled).toBe(true);
    await pick(dialog, "동아리");
    await click("여기로 이동");
    expect(screen.getByText("보드에 두면 24명이 보게 됩니다")).toBeTruthy();
    expect(api.UMove).not.toHaveBeenCalled();
    await click("보드에 두기");
    expect(api.CCopy).toHaveBeenCalledWith(["예산"], { space: "b1", parent: null });
  });
  it("검색에서 여러 자리의 것을 골라도, 하나라도 밖에서 오면 알린다", async () => {
    const found = [file("공용", { space: "b1" }), file("비밀")].map((item) => ({ ...item, spaceName: "", path: [] }));
    api.RSearch.mockResolvedValue({ items: found, more: false });
    await open();
    fireEvent.change(screen.getByRole("searchbox", { name: "내 자료 검색" }), { target: { value: "파일" } });
    await screen.findByText("비밀.xlsx");
    await click("공용.xlsx 선택", "checkbox");
    await click("비밀.xlsx 선택", "checkbox");
    await click("이동");
    await pick(screen.getByRole("dialog"), "동아리");
    await click("여기로 이동");
    expect(screen.getByText("보드에 두면 24명이 보게 됩니다")).toBeTruthy();
  });
});

describe("업로드", () => {
  const send = (names: string[]) =>
    act(async () => void fireEvent.change(screen.getByTestId("drive-file-input"), { target: { files: names.map((name) => new File(["a"], name)) } }));
  it("같은 이름이 있으면 묻고, 새 버전으로 올릴 수 없는 것은 그 답이 없다", async () => {
    api.CSameNames.mockResolvedValue([{ name: "a.txt", id: "1", canVersion: true }, { name: "b.txt", id: "2", canVersion: false }]);
    api.CFile.mockResolvedValue({ item: file("new") });
    api.CVersion.mockResolvedValue({ item: file("1") });
    await open();
    await send(["a.txt", "b.txt", "c.txt"]);
    await settle();
    fireEvent.click(screen.getByRole("radio", { name: /새 버전으로 업로드/ }));
    await click("다음");
    expect(screen.queryByRole("radio", { name: /새 버전으로 업로드/ })).toBeNull();
    await click("업로드", "button", screen.getAllByRole("button", { name: "업로드" }).length - 1);
    await waitFor(() => expect(api.CFile).toHaveBeenCalledTimes(2));
    expect(api.CVersion.mock.calls.map(([id]) => id)).toEqual(["1"]);
    expect(api.CFile.mock.calls.map(([, sent, options]) => [sent.name, options.keepBoth]).sort()).toEqual([["b.txt", true], ["c.txt", true]]);
  });
});

describe("주소", () => {
  it("폴더를 열면 주소에 남는다", async () => {
    await open();
    await click(/^상담/);
    expect(search).toBe("?drive=me&folder=상담");
  });
  it("자료 하나의 링크는 그 폴더와 정보를 열고, 볼 수 없으면 까닭을 말한다", async () => {
    api.RItem.mockResolvedValue({ space: OPEN, path: [], item: { ...file("표", { space: "b1", parent: "f9" }), versions: 1, totalBytes: 10 } });
    await open("/boards?item=표#materials");
    expect(readPlace(search)).toEqual({ drive: "b1", folder: "f9", item: "표" });
    cleanup();
    api.RItem.mockRejectedValue(new Error("404"));
    await open("/boards?item=x#materials");
    expect(screen.getByText("이 자료를 열 수 없습니다")).toBeTruthy();
  });
  it("보드 목록에 없는 보드도 열었으면 쓸 수 있는 만큼 만들고 옮길 수 있다", async () => {
    const other = { ...OPEN, id: "b9", name: "다른 보드", canManage: true };
    api.RSpace.mockImplementation(async (id: string) => ({ ...(id === "me" ? ME : other), used: 0, limit: null, readers: 3 }));
    api.RItems.mockResolvedValue(inside(other, [file("표", { space: "b9" })]));
    await open("/boards?drive=b9#materials");
    expect(screen.getByRole("button", { name: "새로 만들기" })).toBeTruthy();
    await menuOf("표.xlsx");
    await click("이동", "menuitem");
    expect(within(screen.getByRole("dialog")).getByRole("button", { name: "다른 보드" })).toBeTruthy();
  });
  it("보드로 좁힌 옛 자료 주소는 받은 파일로 연다", async () => {
    await open("/boards?mBoard=b1#materials");
    expect(screen.getByText("받은 파일 목록 true")).toBeTruthy();
  });
});
