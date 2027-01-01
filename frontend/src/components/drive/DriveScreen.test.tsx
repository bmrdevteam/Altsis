import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Location, MemoryRouter, useLocation } from "react-router-dom";
import { DriveAPI } from "hooks/useDriveAPI";
import { DRAG_TYPE } from "./DriveList";
import DriveScreen from "./DriveScreen";
import { readPlace } from "./driveView";
import { touch } from "./file/untouched";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let mockSharing: object | null = null;
jest.mock("components/share/ShareDialog", () => ({ __esModule: true, default: ({ id }: { id: string }) => <p>공유 창 {id}</p> }));
jest.mock("contexts/authContext", () => ({
  useAuthMaybe: () => mockSharing,
  useAuth: () => ({ currentSchool: { _id: "s1" }, currentSeason: { _id: "t1" }, currentUser: { _id: "u1", academyId: "a1" } }),
}));
jest.mock("pages/boards/altBoard/FilePreviewModal", () => ({ file }: { file: { originalName: string } | null }) => (file ? <p>미리보기 {file.originalName}</p> : null));
let mockStart: object = {};
jest.mock("components/samples/SamplePicker", () => ({
  __esModule: true,
  default: ({ onStart }: { onStart: (start: object) => Promise<void> }) => <button onClick={() => onStart(mockStart)}>이 샘플로 시작</button>,
}));
jest.mock("./file/DriveFile", () => ({
  __esModule: true,
  default: ({ id, onGo }: { id: string; onGo: (id: string, as?: string) => void }) => (
    <>
      <button onClick={() => onGo("")}>닫기</button>
      <button onClick={() => onGo(id, "versions")}>버전 보기</button>
    </>
  ),
}));
// 시트·발표·한글의 빈 파일은 무거운 라이브러리가 만든다. 여기서는 이름과 자리만 본다.
jest.mock("./file/fileContent", () => ({
  ...jest.requireActual("./file/fileContent"),
  blankFile: async ({ ext }: { ext: string }, title: string) => new File([], `${title}.${ext}`),
}));
jest.mock("hooks/useDriveAPI", () => {
  const names = ["RSpaces", "RSpace", "RItems", "RItem", "RSearch", "RTrash", "RSignedUrl", "CFolder", "CSameNames", "CFile", "CVersion", "UName", "UMove", "CCopy", "UTrash", "URestore", "DItem", "RContent", "RText", "RVersions", "RThumbs", "UContent", "UThumb", "UCoEdit", "CRestore"];
  return { DriveAPI: Object.fromEntries(names.map((name) => [name, jest.fn()])) };
});
const api = DriveAPI as unknown as Record<string, jest.Mock>;

const ME = { id: "me", type: "user", name: "", canWrite: true, canManage: true };
const OPEN = { id: "b1", type: "board", name: "동아리", canWrite: true, canManage: false };
const READ = { id: "b2", type: "board", name: "공지", canWrite: false, canManage: false };
const file = (id: string, over = {}) => ({
  id, space: "me", parent: null, kind: "file", name: `${id}.xlsx`, ext: "xlsx", fileType: "sheet", size: 10, viewable: false,
  createdAt: "2026-12-01T00:00:00Z", createdByName: "이서연", modifiedAt: "2026-12-01T00:00:00Z", modifiedByName: "이서연", can: { change: true, edit: true }, version: "v1", ...over,
});
const folder = (id: string, over = {}) => file(id, { kind: "folder", name: id, count: 2, size: undefined, ...over });
const inside = (space: object, items: object[]) => ({ space, path: [], items, nextCursor: null });
const ok = (ids: string[]) => Promise.resolve(ids.map((id) => ({ id, ok: true })));

let search = "";
let place: Location | null = null;
const Watch = () => {
  place = useLocation();
  search = decodeURIComponent(place.search);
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
  jest.clearAllMocks();
  mockSharing = null;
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

it("자리를 읽지 못하면 보드가 없다고 하지 않고 다시 불러오게 한다", async () => {
  api.RSpaces.mockRejectedValueOnce({ response: { status: 504 } });
  await open();
  expect(screen.getByText("드라이브를 불러오지 못했습니다")).toBeTruthy();
  expect(screen.queryByText("볼 수 있는 보드가 없습니다")).toBeNull();
  await click("다시 불러오기");
  await settle();
  expect(screen.queryByText("드라이브를 불러오지 못했습니다")).toBeNull();
  expect(screen.getByText("상담")).toBeTruthy();
});

describe("빈 드라이브", () => {
  const media = (coarse: boolean) =>
    (window.matchMedia = jest.fn((query: string) => ({ matches: coarse && query === "(pointer: coarse)", addEventListener: jest.fn(), removeEventListener: jest.fn(), addListener: jest.fn(), removeListener: jest.fn() })) as never);

  it.each([
    [false, "파일을 끌어다 놓거나 업로드하세요. 내 드라이브는 나만 봅니다."],
    [true, "내 드라이브는 나만 봅니다."],
  ])("손가락으로 쓰는 기기(%s)에서는 끌어다 놓으라고 하지 않는다", async (coarse, desc) => {
    media(coarse);
    api.RItems.mockResolvedValue(inside(ME, []));
    await open();
    expect(screen.getByText(desc)).toBeTruthy();
  });
});

describe("메뉴는 할 수 있는 일만 보인다", () => {
  it("내 자료", async () => {
    await open();
    expect(await menuOf("예산.xlsx")).toEqual(["열기", "편집", "선택", "이름 바꾸기", "이동", "사본 만들기", "다운로드", "글로 공개", "버전 기록", "정보", "휴지통으로"]);
  });
  it("고칠 수 없는 보드 자료는 저장·링크만 있고, 만들기 단추가 없다", async () => {
    api.RItems.mockResolvedValue(inside(READ, [file("안내", { space: "b2", can: { change: false, edit: false } })]));
    await open("/boards?drive=b2#materials");
    expect(screen.queryByRole("button", { name: /새로 만들기|업로드/ })).toBeNull();
    expect(await menuOf("안내.xlsx")).toEqual(["열기", "선택", "사본 만들기", "다운로드", "내 드라이브에 저장", "링크 복사", "글로 공개", "정보"]);
    await click("내 드라이브에 저장", "menuitem");
    expect(api.CCopy).toHaveBeenCalledWith(["안내"], { space: "me", parent: null });
    expect(screen.getByText("내 드라이브에 저장했습니다")).toBeTruthy();
  });
  it("내 자료가 없는 사람(학부모)은 보드 자료부터 보이고 저장이 없다", async () => {
    api.RSpaces.mockResolvedValue({ me: null, boards: [READ] });
    api.RItems.mockResolvedValue(inside(READ, [file("안내", { space: "b2", can: { change: false, edit: false } })]));
    await open();
    expect(screen.queryByRole("button", { name: "내 드라이브" })).toBeNull();
    await click("공지", "button", 1);
    expect(await menuOf("안내.xlsx")).toEqual(["열기", "선택", "다운로드", "링크 복사", "정보"]);
  });
});

describe("외부 공유", () => {
  beforeEach(() => {
    mockSharing = { currentSchool: { _id: "s1", shareEnabled: true }, currentRegistration: { role: "teacher" }, currentUser: { auth: "member", schools: [] } };
  });
  it("파일의 메뉴와 하나만 고른 파일에서 연다. 폴더와 여러 개는 없다", async () => {
    await open();
    expect(await menuOf("예산.xlsx")).toContain("외부 공유");
    await click("외부 공유", "menuitem");
    expect(screen.getByText("공유 창 예산")).toBeTruthy();
    expect(await menuOf("상담")).not.toContain("외부 공유");
    await click("예산.xlsx 선택", "checkbox");
    expect(screen.getByRole("button", { name: "외부 공유" })).toBeTruthy();
    await click("명단.xlsx 선택", "checkbox");
    expect(screen.queryByRole("button", { name: "외부 공유" })).toBeNull();
  });
  it("바꿀 수 없는 파일에는 없다", async () => {
    api.RItems.mockResolvedValue(inside(READ, [file("안내", { space: "b2", can: { change: false, edit: false } })]));
    await open("/boards?drive=b2#materials");
    expect(await menuOf("안내.xlsx")).not.toContain("외부 공유");
  });
});

describe("고르기", () => {
  it("열자마자 고른 것이 잠시 뒤에 풀리지 않는다", async () => {
    jest.useFakeTimers();
    try {
      const wait = (ms: number) => act(async () => void jest.advanceTimersByTime(ms));
      render(
        <MemoryRouter initialEntries={["/boards#materials"]}>
          <DriveScreen received={() => null} />
        </MemoryRouter>,
      );
      await wait(0);
      await click("예산.xlsx 선택", "checkbox");
      await wait(1000);
      expect(screen.getByRole("checkbox", { name: "예산.xlsx 선택" })).toBeChecked();
    } finally {
      jest.useRealTimers();
    }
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
    fireEvent.change(screen.getByRole("searchbox", { name: "내 드라이브 검색" }), { target: { value: "파일" } });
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

describe("폴더째 업로드", () => {
  const send = (paths: string[]) => {
    const files = paths.map((path) => Object.defineProperty(new File(["a"], path.split("/").pop() ?? ""), "webkitRelativePath", { value: path }));
    return act(async () => void fireEvent.change(screen.getByTestId("drive-folder-input"), { target: { files } }));
  };
  it("폴더를 위에서부터 한 번씩 만들고, 컴퓨터가 남긴 파일은 뺀다", async () => {
    api.CFolder.mockImplementation(async ({ parent }: { parent: string | null }, name: string) => folder(`${parent ?? ""}/${name}`));
    api.CSameNames.mockResolvedValue([]);
    api.CFile.mockResolvedValue({ item: file("new") });
    await open();
    await send(["수업/가.txt", "수업/1주/나.txt", "수업/1주/다.txt", "수업/.DS_Store"]);
    await waitFor(() => expect(api.CFile).toHaveBeenCalledTimes(3));
    expect(api.CFolder.mock.calls.map(([to, name, reuse]) => [to.parent, name, reuse])).toEqual([[null, "수업", true], ["/수업", "1주", true]]);
    expect(api.CFile.mock.calls.map(([to, sent]) => [to.parent, sent.name])).toEqual([["/수업", "가.txt"], ["/수업/1주", "나.txt"], ["/수업/1주", "다.txt"]]);
  });
  it("500개가 넘으면 하나도 올리지 않는다", async () => {
    await open();
    await send(Array.from({ length: 501 }, (_, i) => `수업/${i}.txt`));
    expect(window.alert).toHaveBeenCalledWith(expect.stringContaining("500개까지"));
    expect(api.CFolder).not.toHaveBeenCalled();
  });
});

describe("만들기와 열기", () => {
  const onPhone = (narrow: boolean) => {
    window.matchMedia = jest.fn(() => ({ matches: narrow, addEventListener: jest.fn(), removeEventListener: jest.fn(), addListener: jest.fn(), removeListener: jest.fn() })) as never;
  };
  const makeNew = async (kind: string) => {
    api.CFile.mockResolvedValue({ item: file("새") });
    await open("/boards?drive=me&folder=상담#materials");
    await click("새로 만들기");
    await click(kind, "menuitem");
    await waitFor(() => expect(readPlace(search).open).toBe("새"));
    await settle();
  };
  it.each([
    ["넓은 화면", "문서", "새 문서.md"], ["넓은 화면", "시트", "새 시트.xlsx"], ["넓은 화면", "발표", "새 발표.pptx"],
    ["넓은 화면", "한글", "새 한글 문서.hwpx"], ["넓은 화면", "홈페이지", "새 홈페이지.html"],
    ["휴대폰", "문서", "새 문서.md"], ["휴대폰", "발표", "새 발표.pptx"],
  ])("%s에서 새 %s는 이름을 묻지 않고 지금 폴더에 만들어 바로 고치는 화면으로 연다", async (where, kind, name) => {
    onPhone(where === "휴대폰");
    await makeNew(kind);
    const [to, made, options] = api.CFile.mock.calls[0];
    expect([to, made.name, options]).toEqual([{ space: "me", parent: "상담" }, name, { keepBoth: true }]);
    expect(readPlace(search)).toEqual({ drive: "me", folder: "상담", item: "", open: "새", as: "edit" });
    expect(screen.queryByRole("dialog")).toBeNull();
    // 다음 시험에 남지 않게 손댄 것으로 둔다
    touch("새");
  });
  it("폴더는 이름을 받아 만든다", async () => {
    api.CFolder.mockResolvedValue(folder("새 폴더"));
    await open();
    await click("새로 만들기");
    await click("폴더", "menuitem");
    fireEvent.change(screen.getByRole("textbox", { name: "이름" }), { target: { value: "2학기" } });
    await click("만들기");
    expect(api.CFolder).toHaveBeenCalledWith({ space: "me", parent: null }, "2학기");
  });
  it("만들지 못하면 까닭을 알리고 있던 목록으로 돌아온다", async () => {
    api.CFile.mockRejectedValue({ response: { data: { message: "DRIVE_USER_LIMIT" } } });
    await open();
    await click("새로 만들기");
    await click("문서", "menuitem");
    await waitFor(() => expect(window.alert).toHaveBeenCalledTimes(1));
    expect(readPlace(search).open).toBe("");
    expect(screen.getByRole("button", { name: "새로 만들기" })).toBeTruthy();
  });
  it("막 만든 빈 파일을 그대로 닫으면 휴지통에 넣고, 되돌릴 수 있다", async () => {
    await makeNew("문서");
    await click("닫기");
    await settle();
    expect(api.UTrash).toHaveBeenCalledWith(["새"]);
    expect(screen.getByText("1개를 휴지통에 넣었습니다")).toBeTruthy();
    await click("실행 취소");
    expect(api.URestore).toHaveBeenCalledWith(["새"]);
  });
  it.each([["손을 댄 새 파일", async () => void touch("새")], ["버전 기록까지 본 새 파일", () => click("버전 보기")]])("%s은 닫아도 남는다", async (_, act1) => {
    await makeNew("문서");
    await act1();
    await settle();
    await click("닫기");
    await settle();
    expect(readPlace(search).open).toBe("");
    expect(api.UTrash).not.toHaveBeenCalled();
  });
  it.each([
    ["문서", { importedMarkdown: "# 안내", importedTitle: "현장체험학습 안내" }, "현장체험학습 안내.md"],
    ["시트", { importedMode: "sheet", importedFile: new File(["x"], "성적 정리표.xlsx"), importedTitle: "성적 정리표" }, "성적 정리표.xlsx"],
  ])("샘플(%s)로 시작하면 지금 폴더에 파일을 만들고 바로 고치는 화면으로 연다", async (_, start, name) => {
    mockStart = start;
    api.CFile.mockResolvedValue({ item: file("새", { name }) });
    api.RItem.mockReturnValue(new Promise(() => {}));
    await open("/boards?drive=b1&folder=상담#materials");
    await click("새로 만들기");
    await click("샘플", "menuitem");
    await settle();
    await click("이 샘플로 시작");
    await settle();
    const [to, made, options] = api.CFile.mock.calls[0];
    expect([to, made.name, made.size > 0, options]).toEqual([{ space: "b1", parent: "상담" }, name, true, { keepBoth: true }]);
    expect(readPlace(search)).toEqual({ drive: "b1", folder: "상담", item: "", open: "새", as: "edit" });
    expect(screen.queryByRole("button", { name: "이 샘플로 시작" })).toBeNull();
  });
  it.each([["넓은 화면", false], ["휴대폰", true]])("%s의 메뉴에 샘플이 템플릿 위에 있다", async (_, narrow) => {
    onPhone(narrow);
    await open();
    await click("새로 만들기");
    expect(screen.getAllByRole("menuitem").map(({ textContent }) => textContent)).toEqual([
      "폴더", "문서", "시트", "발표", "한글", "홈페이지", "샘플", "템플릿", "파일 업로드", "폴더 업로드",
    ]);
  });
  it("편집기가 여는 형식은 화면 가득, 나머지와 20MB가 넘는 것은 미리보기로 연다", async () => {
    api.RItem.mockReturnValue(new Promise(() => {}));
    api.RItems.mockResolvedValue(inside(ME, [file("예산"), file("사진", { name: "사진.png", ext: "png" }), file("큰것", { size: 21 * 1024 * 1024 })]));
    await open();
    await click(/^사진/);
    expect(screen.getByText("미리보기 사진.png")).toBeTruthy();
    await click(/^큰것/);
    expect(screen.getByText("미리보기 큰것.xlsx")).toBeTruthy();
    expect(await menuOf("큰것.xlsx")).not.toContain("편집");
    await click(/^예산/);
    expect(readPlace(search).open).toBe("예산");
  });
  it("함께 편집은 보드 자료에만, 고칠 수 있는 사람에게 보인다", async () => {
    const item = file("표", { space: "b1" });
    api.RItems.mockResolvedValue(inside(OPEN, [item]));
    api.RItem.mockResolvedValue({ space: OPEN, path: [], item, versions: 1, totalBytes: 10 });
    await open("/boards?item=표#materials");
    await click("함께 편집", "switch");
    expect(api.UCoEdit).toHaveBeenCalledWith("표", true);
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
    expect(readPlace(search)).toEqual({ drive: "b1", folder: "f9", item: "표", open: "", as: "" });
    cleanup();
    api.RItem.mockRejectedValue(new Error("404"));
    await open("/boards?item=x#materials");
    expect(screen.getByText("이 파일을 열 수 없습니다")).toBeTruthy();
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

describe("다른 곳에서 쓰기", () => {
  it("쓸 수 있는 보드를 골라, 이 파일의 내용으로 시작하는 글쓰기를 연다", async () => {
    api.RContent.mockResolvedValue(new ArrayBuffer(2));
    await open();
    await click("예산.xlsx 메뉴");
    await click("글로 공개", "menuitem");
    expect(screen.getAllByRole("radio")).toHaveLength(1);
    await click(/동아리/, "radio");
    await click("글쓰기 열기");
    await waitFor(() => expect(place?.pathname).toMatch(/\/boards\/b1\/create$/));
    expect(place?.state).toMatchObject({ importedMode: "sheet", importedTitle: "예산" });
  });
});

it("폴더에 끌어 놓은 것은 알림에서 바로 제자리로 되돌린다", async () => {
  api.RItems.mockResolvedValue(inside(ME, [folder("상담", { parent: "학기" }), file("표", { parent: "학기" })]));
  api.UMove.mockImplementation(ok);
  await open("/boards?drive=me&folder=학기#materials");
  const row = screen.getAllByText("상담").map((el) => el.closest("[draggable]")).find(Boolean) as Element;
  await act(async () => void fireEvent.drop(row, { dataTransfer: { getData: () => JSON.stringify(["표"]), types: [DRAG_TYPE] } }));
  await settle();
  expect(api.UMove).toHaveBeenLastCalledWith(["표"], { space: "me", parent: "상담" });
  await click("실행 취소");
  expect(api.UMove).toHaveBeenLastCalledWith(["표"], { space: "me", parent: "학기" });
});

describe("왼쪽 칸", () => {
  it("보드 목록을 접고 펴며, 다시 열어도 접은 대로다", async () => {
    await open();
    expect(screen.getByRole("button", { name: "공지" })).toBeTruthy();
    await click("보드 접기");
    expect(screen.queryByRole("button", { name: "공지" })).toBeNull();
    cleanup();
    await open();
    expect(screen.queryByRole("button", { name: "공지" })).toBeNull();
    await click("보드 펼치기");
    expect(screen.getByRole("button", { name: "공지" })).toBeTruthy();
  });
  it("칸을 접으면 그림 단추만 남고, 그대로 옮겨 다닌다", async () => {
    await open();
    api.RTrash.mockResolvedValue([]);
    await click("목록 접기");
    expect(screen.queryByText("보드 드라이브")).toBeNull();
    expect(screen.getByRole("button", { name: "새로 만들기" })).toBeTruthy();
    await click("휴지통");
    expect(search).toBe("?drive=trash");
    await click("목록 펼치기");
    expect(screen.getByText("보드 드라이브")).toBeTruthy();
  });
  it("사용량 막대는 거의 찼을 때만 보인다", async () => {
    await open();
    expect(screen.getByText("100B 중 10B 사용")).toBeTruthy();
    expect(screen.queryByRole("progressbar")).toBeNull();
    cleanup();
    api.RSpace.mockResolvedValue({ ...ME, used: 85, limit: 100, readers: null });
    await open();
    expect(screen.getByRole("progressbar")).toBeTruthy();
  });
});

it("내 드라이브가 없는 계정에는 휴지통도 없다", async () => {
  api.RSpaces.mockResolvedValue({ me: null, boards: [READ] });
  await open();
  expect(screen.queryByRole("button", { name: "휴지통" })).toBeNull();
  expect(screen.getByRole("button", { name: "받은 파일" })).toBeTruthy();
});
