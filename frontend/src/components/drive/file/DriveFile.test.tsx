import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { TAlterPageContext } from "contexts/alterContext";
import { DriveAPI } from "hooks/useDriveAPI";
import DriveFile from "./DriveFile";
import { openHwp } from "components/hwp/hwpPages";
import { dropDraft, readDraft, storeDraft } from "./drafts";
import { isUntouched, markUntouched, touch } from "./untouched";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

jest.mock("contexts/authContext", () => ({
  useAuth: () => ({ currentUser: { _id: "u1", userName: "이서연" } }),
  useAuthMaybe: () => mockSharing,
}));
let mockSharing: object | null = null;
jest.mock("components/share/ShareDialog", () => ({ __esModule: true, default: ({ id }: { id: string }) => <p>공유 창 {id}</p> }));
jest.mock("components/markdown/MarkdownEditor", () => ({ value }: { value: string }) => <p>문서 편집기 {value}</p>);
jest.mock("components/markdown/DocumentView", () => ({ content }: { content: string }) => <p>{content}</p>);
jest.mock("components/markdown/extensions/externalEditReview", () => ({ announceExternalEdit: jest.fn() }));
const mockRegister = jest.fn((_page: unknown) => () => {});
jest.mock("contexts/alterContext", () => {
  const alter = { registerPageContext: (page: unknown) => mockRegister(page) };
  return { useAlter: () => alter, useAlterOptional: () => alter };
});
jest.mock("./drafts", () => ({ dropDraft: jest.fn(async () => {}), storeDraft: jest.fn(async () => {}), readDraft: jest.fn() }));
jest.mock("hooks/useDriveAPI", () => {
  const names = ["RItem", "RContent", "RText", "RHtml", "RVersions", "RSignedUrl", "CFile", "CCopy", "CRestore", "UContent", "UThumb", "UName"];
  return { DriveAPI: Object.fromEntries(names.map((name) => [name, jest.fn()])) };
});
jest.mock("components/hwp/hwpPages", () => ({ ...jest.requireActual("components/hwp/hwpPages"), openHwp: jest.fn(), svgUrl: (svg: string) => svg }));
const api = DriveAPI as unknown as Record<string, jest.Mock>;

const item = (over = {}) => ({
  id: "i1", space: "b1", parent: "f1", kind: "file", name: "글.txt", ext: "txt", fileType: "text", size: 10, version: "v1",
  createdAt: "2026-12-01T00:00:00Z", createdByName: "이서연", modifiedAt: "2026-12-01T00:00:00Z", modifiedByName: "이서연", can: { change: true, edit: true }, ...over,
});
const stored = (over = {}) => ({ space: {}, path: [], item: item(over) });
const bytesOf = (text: string) => new TextEncoder().encode(text).buffer;
const refuse = (message: string) => Promise.reject({ response: { data: { message } } });
const textOf = (file: File) =>
  new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.readAsText(file);
  });

const go = jest.fn();
const settle = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 20))));
const show = async (as: "" | "edit" | "versions" = "") => {
  const view = render(
    <MemoryRouter>
      <DriveFile id="i1" as={as} onGo={go} onChanged={jest.fn()} hasMine />
    </MemoryRouter>,
  );
  await settle();
  return view;
};
const click = async (name: string | RegExp, role = "button") => {
  await act(async () => void fireEvent.click(screen.getByRole(role, { name })));
  await settle();
};
const answer = async (name: string) => {
  await act(async () => void fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name })));
  await settle();
};
/** 글을 고치는 칸. 제목 칸과 가린다 */
const body = () => screen.getByRole("textbox", { name: /\.txt$/ });
const type = (value: string) => fireEvent.change(body(), { target: { value } });

beforeEach(() => {
  jest.clearAllMocks();
  mockSharing = null;
  // jsdom의 Blob에는 없다
  Blob.prototype.arrayBuffer = async () => bytesOf("둘");
  window.alert = jest.fn();
  api.RItem.mockResolvedValue(stored());
  api.RContent.mockResolvedValue(bytesOf("처음 글"));
  api.UContent.mockImplementation(async (_id: string, _file: File) => item({ version: "v2" }));
  (readDraft as jest.Mock).mockResolvedValue(undefined);
});
afterEach(cleanup);

it.each(["", "edit"] as const)("막 연 화면(%s)의 초점은 단추가 아니라 화면에 있어 Enter를 쳐도 나가지 않는다", async (as) => {
  await show(as);
  expect(document.activeElement).toBe(screen.getByRole("region", { name: "글.txt" }));
});

describe("저장", () => {
  it("연 버전 위에 저장하고, 다음 저장은 그 위에 한다", async () => {
    await show("edit");
    expect((screen.getByRole("button", { name: "저장" }) as HTMLButtonElement).disabled).toBe(true);
    type("둘째 글");
    expect(screen.getByText("저장하지 않은 변경이 있습니다")).toBeTruthy();
    await click("저장");
    expect(await textOf(api.UContent.mock.calls[0][1])).toBe("둘째 글");
    expect(api.UContent.mock.calls[0][2]).toEqual({ base: "v1", lost: [], over: false });
    expect(dropDraft).toHaveBeenCalledWith("u1", "i1");
    type("셋째 글");
    fireEvent.keyDown(window, { key: "s", ctrlKey: true });
    await settle();
    expect(api.UContent.mock.calls[1][2].base).toBe("v2");
  });
  it("고친 것이 없으면 Ctrl+S를 눌러도 새 버전을 만들지 않는다", async () => {
    await show("edit");
    fireEvent.keyDown(window, { key: "s", ctrlKey: true });
    await settle();
    expect(api.UContent).not.toHaveBeenCalled();
  });
  it("저장하는 동안 더 고친 것은 저장한 것으로 치지 않는다", async () => {
    let finish = (_next: unknown) => {};
    api.UContent.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    await show("edit");
    type("둘");
    await click("저장");
    type("둘 셋");
    finish(item({ version: "v2" }));
    await settle();
    expect(screen.getByText("저장하지 않은 변경이 있습니다")).toBeTruthy();
    expect(dropDraft).not.toHaveBeenCalled();
  });
  it("저장하고도 커서가 치던 자리에 있다", async () => {
    await show("edit");
    body().focus();
    type("둘");
    const button = screen.getByRole("button", { name: "저장" });
    expect(fireEvent.mouseDown(button)).toBe(false); // 누르는 것만으로 초점을 가져가지 않는다
    let finish = (_next: unknown) => {};
    api.UContent.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    await click("저장");
    body().blur();
    finish(item({ version: "v2" }));
    await settle();
    expect(document.activeElement).toBe(body());
  });
  it("저장하지 못하면 까닭을 말하고 내용은 그대로 둔다", async () => {
    api.UContent.mockImplementation(() => refuse("DRIVE_USER_LIMIT"));
    await show("edit");
    type("둘");
    await click("저장");
    expect(screen.getByRole("dialog", { name: "저장하지 못했습니다" })).toBeTruthy();
    await click("계속 편집");
    expect((body() as HTMLTextAreaElement).value).toBe("둘");
  });
});

describe("외부 공유", () => {
  it("파일을 연 화면에서 공유 창을 연다", async () => {
    mockSharing = { currentSchool: { _id: "s1", shareEnabled: true }, currentRegistration: { role: "teacher" }, currentUser: { auth: "member", schools: [] } };
    await show();
    await click("외부 공유");
    expect(screen.getByText("공유 창 i1")).toBeTruthy();
  });
  it("열려 있지 않은 사람에게는 없다", async () => {
    await show();
    expect(screen.queryByRole("button", { name: "외부 공유" })).toBeNull();
  });
});

describe("막 만든 빈 파일", () => {
  beforeEach(() => markUntouched("i1"));
  afterEach(() => void touch("i1"));
  const titleBox = () => screen.getByRole("textbox", { name: "제목" }) as HTMLInputElement;
  it("열었다가 그대로 나가면 손대지 않은 것이다. 제목 칸을 누르면 이름이 통째로 골라진다", async () => {
    const view = await show("edit");
    act(() => titleBox().focus());
    expect([titleBox().selectionStart, titleBox().selectionEnd]).toEqual([0, 1]);
    view.unmount();
    expect(isUntouched("i1")).toBe(true);
  });
  it("제목을 바꾸면 손댄 것이다", async () => {
    api.UName.mockResolvedValue({ item: item({ name: "새 이름.txt" }) });
    const view = await show("edit");
    fireEvent.change(titleBox(), { target: { value: "새 이름" } });
    view.unmount();
    expect(isUntouched("i1")).toBe(false);
  });
  it("저장하거나, 저장하지 않은 글이 이 기기에 남으면 손댄 것이다", async () => {
    await show("edit");
    type("둘");
    await click("저장");
    expect(isUntouched("i1")).toBe(false);
    cleanup();
    markUntouched("i1");
    const view = await show("edit");
    type("셋");
    view.unmount();
    expect(isUntouched("i1")).toBe(false);
  });
  it("쓴 것을 버리고 나가면 빈 파일 그대로다", async () => {
    const view = await show("edit");
    type("둘");
    await click("뒤로");
    await answer("저장하지 않기");
    expect(go).toHaveBeenCalledWith("", "");
    view.unmount();
    expect(isUntouched("i1")).toBe(true);
  });
});

describe("제목", () => {
  const titleBox = () => screen.getByRole("textbox", { name: "제목" }) as HTMLInputElement;
  const retitle = async (value: string) => {
    fireEvent.change(titleBox(), { target: { value } });
    await act(async () => void fireEvent.blur(titleBox()));
    await settle();
  };
  it("고치는 중에 제목을 바꾸고, 쓰던 글은 그대로 둔다", async () => {
    api.UName.mockResolvedValue({ item: item({ name: "새 이름.txt", version: "v9" }) });
    await show("edit");
    type("쓰던 글");
    expect(titleBox().value).toBe("글");
    await retitle(" 새 이름 ");
    expect(api.UName.mock.calls).toEqual([["i1", "새 이름.txt"]]);
    expect(titleBox().value).toBe("새 이름");
    expect((body() as HTMLTextAreaElement).value).toBe("쓰던 글");
    // 저장의 답에 든 옛 이름으로 돌아가지 않는다
    await click("저장");
    expect(api.UContent.mock.calls[0][2].base).toBe("v1");
    expect(titleBox().value).toBe("새 이름");
  });
  it("치던 제목을 둔 채 뒤로 가기로 나가도 바뀐다", async () => {
    api.UName.mockResolvedValue({ item: item({ name: "새 이름.txt" }) });
    const view = await show("edit");
    fireEvent.change(titleBox(), { target: { value: "새 이름" } });
    view.unmount();
    expect(api.UName.mock.calls).toEqual([["i1", "새 이름.txt"]]);
  });
  it("Ctrl+S는 치던 제목도 바꾼다", async () => {
    api.UName.mockResolvedValue({ item: item({ name: "새 이름.txt" }) });
    await show("edit");
    fireEvent.change(titleBox(), { target: { value: "새 이름" } });
    fireEvent.keyDown(titleBox(), { key: "s", ctrlKey: true });
    await settle();
    expect(api.UName).toHaveBeenCalledWith("i1", "새 이름.txt");
  });
  it("같은 이름이 있으면 까닭을 말하고 친 글을 남긴다. Esc를 누르면 지금 이름으로 돌아온다", async () => {
    api.UName.mockImplementation(() => refuse("DRIVE_NAME_TAKEN"));
    await show("edit");
    await retitle("둘째");
    expect(screen.getByRole("alert").textContent).toBe("같은 이름이 이미 있습니다.");
    expect(titleBox().value).toBe("둘째");
    fireEvent.keyDown(titleBox(), { key: "Escape" });
    expect(titleBox().value).toBe("글");
    expect(screen.queryByRole("alert")).toBeNull();
  });
  it("비우거나 그대로 두면 보내지 않고, 바꿀 수 없는 사람은 고칠 수 없다", async () => {
    const view = await show("edit");
    await retitle("  ");
    expect(titleBox().value).toBe("글");
    await retitle("글");
    expect(api.UName).not.toHaveBeenCalled();
    view.unmount();
    api.RItem.mockResolvedValue(stored({ can: { change: false, edit: true } }));
    await show("edit");
    expect(titleBox().readOnly).toBe(true);
  });
});

describe("Alter", () => {
  const page = () => {
    const calls = mockRegister.mock.calls;
    return calls[calls.length - 1][0] as unknown as TAlterPageContext;
  };
  it("고치는 화면에서는 초안을 편집기에 넣고, 저장은 사람이 한다", async () => {
    await show("edit");
    expect(page()).toMatchObject({ pageType: "document", label: "드라이브 · 글.txt" });
    expect(page().getDocument?.()).toMatchObject({ title: "글", content: "처음 글" });
    await act(async () => void page().applyDocumentDraft?.({ title: "다른 제목", content: "Alter가 쓴 글" }));
    expect((body() as HTMLTextAreaElement).value).toBe("Alter가 쓴 글");
    expect(screen.getByText("저장하지 않은 변경이 있습니다")).toBeTruthy();
    expect(api.UContent).not.toHaveBeenCalled();
  });
  it("보기만 하는 화면은 글만 알리고 넣을 곳이 없다", async () => {
    await show();
    expect(page().applyDocumentDraft).toBeUndefined();
    expect(JSON.stringify(page().getChatSnapshot?.())).toContain("처음 글");
  });
});

describe("다른 사람이 먼저 저장했을 때", () => {
  const collide = async () => {
    api.UContent.mockImplementationOnce(() => refuse("DRIVE_CHANGED"));
    await show("edit");
    api.RItem.mockResolvedValue(stored({ version: "v7", modifiedByName: "박지후" }));
    type("내 글");
    await click("저장");
    expect(screen.getByText("박지후 님이 먼저 저장했습니다")).toBeTruthy();
  };
  it("처음 답은 같은 폴더의 사본이다", async () => {
    api.CFile.mockResolvedValue({ item: item({ id: "i2", version: "w1" }) });
    await collide();
    await click("사본으로 저장");
    const [to, file, options] = api.CFile.mock.calls[0];
    expect([to, file.name, options]).toEqual([{ space: "b1", parent: "f1" }, "글 (이서연).txt", { keepBoth: true }]);
    expect(go).toHaveBeenCalledWith("i2", "edit");
  });
  it("새 버전으로 저장하면 먼저 저장된 것 위에 얹는다", async () => {
    await collide();
    await click(/새 버전으로 저장/, "radio");
    await click("새 버전으로 저장");
    expect(api.UContent.mock.calls[1][2]).toMatchObject({ base: "v7", over: true });
    type("더 고친 글");
    await click("저장");
    expect(api.UContent.mock.calls[2][2].over).toBe(false);
  });
});

describe("나갈 때", () => {
  it("고치지 않았으면 그냥 닫고, 고쳤으면 묻는다", async () => {
    await show("edit");
    await click("뒤로");
    expect(go).toHaveBeenCalledWith("", "");
    go.mockClear();
    type("둘");
    await click("뒤로");
    expect(go).not.toHaveBeenCalled();
    await click("저장하지 않기");
    expect(go).toHaveBeenCalledWith("", "");
    expect(api.UContent).not.toHaveBeenCalled();
  });
  it("저장이 안 되면 나가지 않는다", async () => {
    api.UContent.mockImplementation(() => refuse("DRIVE_USER_LIMIT"));
    await show("edit");
    type("둘");
    await click("뒤로");
    await answer("저장");
    expect(go).not.toHaveBeenCalled();
  });
  it("고친 채 화면이 사라지면 이 기기에 남기고, 다음에 이어서 쓴다", async () => {
    const { unmount } = await show("edit");
    type("둘");
    unmount();
    await settle();
    expect(storeDraft).toHaveBeenCalledWith("u1", "i1", expect.objectContaining({ version: "v1", lost: [] }));

    (readDraft as jest.Mock).mockResolvedValue({ bytes: bytesOf("둘"), version: "v0", savedAt: Date.now(), lost: ["memo:1"] });
    await show("edit");
    await click("이어서 편집");
    expect((body() as HTMLTextAreaElement).value).toBe("둘");
    await click("저장");
    expect(api.UContent.mock.calls[0][2]).toEqual({ base: "v0", lost: ["memo:1"], over: false });
  });
});

describe("사라지는 내용이 있으면", () => {
  beforeEach(() => {
    api.RItem.mockResolvedValue(stored({ name: "글.md", ext: "md", version: `m${Math.random()}` }));
    api.RContent.mockResolvedValue(bytesOf("<!-- 숨은 말 --> 글"));
  });
  it("먼저 묻고, 처음 답은 사본에서 고치는 것이다", async () => {
    api.CCopy.mockResolvedValue([{ id: "i1", ok: true, item: item({ id: "i2" }) }]);
    await show("edit");
    expect(screen.queryByText(/문서 편집기/)).toBeNull();
    expect(screen.getByText("숨은 주석")).toBeTruthy();
    await answer("편집");
    expect(api.CCopy).toHaveBeenCalledWith(["i1"], { space: "b1", parent: "f1" });
    expect(go).toHaveBeenCalledWith("i2", "edit");
  });
  it("바로 고치겠다고 하면 연다", async () => {
    await show("edit");
    await click(/이 파일을 바로 편집/, "radio");
    await answer("편집");
    expect(screen.getByText(/문서 편집기/)).toBeTruthy();
  });
});

describe("보기와 버전 기록", () => {
  it("고칠 수 없는 사람에게는 편집과 버전이 없고, 주소로도 편집이 열리지 않는다", async () => {
    api.RItem.mockResolvedValue(stored({ can: { change: false, edit: false } }));
    await show("edit");
    expect(screen.getByText("처음 글")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /편집|버전/ })).toBeNull();
  });
  it("옛 버전을 고르면 그것을 보여 주고 복원한다", async () => {
    const version = { byName: "이서연", how: "edit", original: false, size: 3, lost: [] };
    api.RVersions.mockResolvedValue([
      { ...version, id: "v1", current: true, savedAt: "2026-12-02T00:00:00Z" },
      { ...version, id: "v0", current: false, savedAt: "2026-12-01T00:00:00Z", how: "upload", original: true, lost: ["chart:2"] },
    ]);
    api.CRestore.mockResolvedValue(item({ version: "v2" }));
    await show("versions");
    expect(screen.getByText("사라진 것: 차트 2개")).toBeTruthy();
    api.RContent.mockResolvedValue(bytesOf("옛 글"));
    await click(/처음 버전/);
    expect(api.RContent).toHaveBeenLastCalledWith("i1", "v0");
    expect(screen.getByText("옛 글")).toBeTruthy();
    await click("이 버전으로 복원");
    expect(api.CRestore).toHaveBeenCalledWith("i1", "v0");
    expect(api.RContent).toHaveBeenLastCalledWith("i1", "v2");
  });
  it("한글 파일은 쪽마다 모양 그대로 보이고, 글자 보기로 바꿀 수 있다", async () => {
    const close = jest.fn();
    (openHwp as jest.Mock).mockResolvedValue({ count: 2, text: "가정 통신문", tracked: false, draw: async (page: number) => `<svg viewBox="0 0 100 ${page + 1}00">`, close });
    window.IntersectionObserver = class {
      constructor(private seen: (entries: object[]) => void) {}
      observe = () => this.seen([{ isIntersecting: true }]);
      disconnect = () => {};
    } as never;
    URL.revokeObjectURL = jest.fn();
    api.RItem.mockResolvedValue(stored({ name: "안내.hwp", ext: "hwp" }));
    const { unmount } = await show();
    expect(screen.getAllByRole("img").map((page) => page.getAttribute("alt"))).toEqual(["2쪽 가운데 1쪽", "2쪽 가운데 2쪽"]);
    expect(screen.getAllByRole("listitem")[1].style.aspectRatio).toBe("100 / 200");
    expect(screen.queryByText("가정 통신문")).toBeNull();
    expect(screen.getByRole("button", { name: "문서로 바꾸기" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "편집" })).toBeTruthy();
    await click("글자로 보기");
    expect(screen.getByText("가정 통신문")).toBeTruthy();
    unmount();
    expect(close).toHaveBeenCalled();
  });
  it("그리지 못한 한글 파일은 글자만 보이고, 고칠 수 없는 보드면 새 문서를 내 자료에 만든다", async () => {
    (openHwp as jest.Mock).mockRejectedValue(new Error("broken"));
    api.RItem.mockResolvedValue(stored({ name: "안내.hwp", ext: "hwp", can: { change: false, edit: false } }));
    api.RText.mockResolvedValue({ text: "가정 통신문", cut: false });
    api.CFile.mockResolvedValue({ item: item({ id: "i3" }) });
    await show();
    expect(screen.getByText("가정 통신문")).toBeTruthy();
    await click("문서로 바꾸기");
    expect(api.CFile.mock.calls[0][0]).toEqual({ space: "me", parent: null });
    expect(api.CFile.mock.calls[0][1].name).toBe("안내.md");
  });
  it("지워졌거나 볼 수 없으면 까닭을 말한다", async () => {
    api.RItem.mockRejectedValue(new Error("404"));
    await show();
    expect(screen.getByText("이 파일을 열 수 없습니다")).toBeTruthy();
    expect(screen.getByRole("region", { name: "이 파일을 열 수 없습니다" })).toBeTruthy();
    await click("드라이브로 가기");
    expect(go).toHaveBeenCalledWith("");
  });
});

describe("이름을 짓지 않은 파일", () => {
  const fresh = { name: "새 문서 (2).txt" };
  const titleBox = () => screen.getByRole("textbox", { name: "제목" }) as HTMLInputElement;
  beforeEach(() => {
    api.RItem.mockResolvedValue(stored(fresh));
    api.UName.mockImplementation(async (_id: string, name: string) => ({ item: item({ name }) }));
  });
  it("저장하면 내용의 제목이 이름이 되고, 다음 저장에서는 바꾸지 않는다", async () => {
    await show("edit");
    type("# 바다 여행: 안내\n글");
    await click("저장");
    expect(api.UName.mock.calls).toEqual([["i1", "바다 여행 안내.txt", { keepBoth: true }]]);
    expect(titleBox().value).toBe("바다 여행 안내");
    type("# 산 여행");
    await click("저장");
    expect(api.UName).toHaveBeenCalledTimes(1);
  });
  it("이름을 못 바꿔도 저장은 저장이다", async () => {
    api.UName.mockImplementation(() => refuse("DRIVE_DENIED"));
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    await show("edit");
    type("바다 여행");
    await click("저장");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(titleBox().value).toBe("새 문서 (2)");
    warn.mockRestore();
  });
  it("직접 지은 이름은 덮지 않는다", async () => {
    await show("edit");
    type("바다 여행");
    fireEvent.change(titleBox(), { target: { value: "내 이름" } });
    fireEvent.blur(titleBox());
    await click("저장");
    expect(api.UName.mock.calls.map(([, name]) => name)).toEqual(["내 이름.txt"]);
  });
  it("이름이 있는 파일은 그대로다", async () => {
    api.RItem.mockResolvedValue(stored());
    await show("edit");
    type("바다 여행");
    await click("저장");
    expect(api.UName).not.toHaveBeenCalled();
  });
});
