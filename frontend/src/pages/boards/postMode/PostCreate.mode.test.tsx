/** 문서 쓰기 화면의 모드(시트·홈페이지): 저장할 때 원본 파일과 뽑은 글이 함께 가고, 저장된 문서는 다른 모드로 옮겨도 그대로다. */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import PostCreate from "../PostCreate";
import PostWrite from "../PostWrite";

const mockCreate = jest.fn();
const mockUpdate = jest.fn();
const mockUpload = jest.fn();
let mockPost: any = null;
let mockLost: any[] = [];
const mockDrafts = new Map<string, any>();

jest.mock("components/drive/file/lostParts", () => ({
  ...jest.requireActual("components/drive/file/lostParts"),
  findLost: async () => mockLost,
}));
// jsdom에는 IndexedDB가 없다
jest.mock("utils/deviceDrafts", () => ({
  readDraft: async (_user: string, spot: string) => mockDrafts.get(spot),
  storeDraft: async (_user: string, spot: string, draft: any) => void mockDrafts.set(spot, { ...draft, savedAt: Date.now() }),
  dropDraft: async (_user: string, spot: string) => void mockDrafts.delete(spot),
}));

jest.mock("contexts/authContext", () => {
  const auth = { currentUser: { _id: "u1", userId: "u1" }, currentSchool: { school: "s" } };
  return { useAuth: () => auth, useAuthMaybe: () => auth };
});
jest.mock("hooks/useAppPrefix", () => ({ useAppPrefix: () => "/a/s" }));
jest.mock("hooks/useRegisterAlterDocument", () => ({ __esModule: true, default: () => {} }));
jest.mock("hooks/useAPIv2", () => {
  const api = {
    BoardAPI: { RBoard: async () => ({ board: { _id: "b1", name: "보드", school: "s" } }) },
    UserAPI: { RUsers: async () => ({ users: [] }) },
    ChatAPI: {},
    AltFormAPI: { RAltForms: async () => ({ forms: [] }) },
    PostAPI: {
      RPost: async () => ({ post: mockPost }),
      CPost: (props: any) => mockCreate(props),
      UPost: (props: any) => mockUpdate(props),
      CUploadPostFile: (props: any) => mockUpload(props),
    },
  };
  return { __esModule: true, ALERT_ERROR: jest.fn(), default: () => api };
});
jest.mock("hooks/useSourceFileAPI", () => {
  const api = { RPostSource: async () => new ArrayBuffer(1) };
  return { __esModule: true, default: () => api };
});
/** 진짜 편집기처럼 화면이 준 「파일」 도구를 탭 안에 그린다. 그릴 때마다 새 부품이면 연 메뉴가 닫히므로 밖에 하나만 둔다. */
const MockFileTab = () => {
  const { createElement, useState } = require("react");
  const { useRibbonHost } = require("components/editorRibbon/ribbonHost");
  const [open, setOpen] = useState(false);
  const { file } = useRibbonHost();
  return createElement("div", null, createElement("button", { role: "tab", onClick: () => setOpen(true) }, "파일"), open && file);
};
const mockFileTab = () => require("react").createElement(MockFileTab);
jest.mock("components/markdown", () => ({
  MarkdownEditor: ({ value, onChange, onUserEdit }: any) => (
    <>
      {mockFileTab()}
      <textarea
        aria-label="글"
        value={value}
        onChange={(e) => {
          onUserEdit?.();
          onChange(e.target.value);
        }}
      />
    </>
  ),
}));
jest.mock("components/markdown/EmbedDialog", () => ({ __esModule: true, default: () => null }));
jest.mock("components/sheetBook/bookFile", () => {
  const { bookOfTables } = require("components/sheetBook/book");
  return {
    ...jest.requireActual("components/sheetBook/bookFile"),
    bookToFile: async (_book: unknown, name: string) =>
      Object.assign(new File(["x"], name), { arrayBuffer: async () => new ArrayBuffer(1) }),
    bookFromBytes: async () => bookOfTables([{ name: "예산", rows: [["간식"]] }], "시트1"),
  };
});
jest.mock("components/sitePage/SiteEditor", () => {
  const { forwardRef, useImperativeHandle } = require("react");
  return {
    __esModule: true,
    default: forwardRef(({ html, onEdit }: any, ref: any) => {
      useImperativeHandle(ref, () => ({ read: async () => html }));
      return (
        <>
          {mockFileTab()}
          <button onClick={onEdit}>홈페이지 고치기</button>
        </>
      );
    }),
  };
});
jest.mock("components/sheetBook/SheetEditor", () => {
  const { forwardRef, useImperativeHandle } = require("react");
  return {
    __esModule: true,
    default: forwardRef(({ book, onEdit }: any, ref: any) => {
      useImperativeHandle(ref, () => ({ read: async () => book }));
      return (
        <>
          {mockFileTab()}
          <button onClick={onEdit}>시트 고치기</button>
        </>
      );
    }),
  };
});

const SAVED = { fileName: "예산.xlsx", fileSize: 1, key: "a/posts/old.xlsx", mimeType: "", url: "u" };
const EXTRA = { fileName: "안내.pdf", fileSize: 1, key: "a/posts/x.pdf", mimeType: "", url: "v" };

beforeEach(() => {
  mockPost = null;
  mockLost = [];
  mockDrafts.clear();
  mockCreate.mockReset().mockResolvedValue({ post: { _id: "p9" } });
  mockUpdate.mockReset().mockResolvedValue({ post: { revision: 1 } });
  mockUpload.mockReset().mockResolvedValue({ ...SAVED, key: "a/posts/new.xlsx" });
  window.alert = jest.fn();
  window.confirm = jest.fn(() => true);
});

const open = async (props = {}) => {
  render(
    <MemoryRouter>
      <PostCreate boardId="b1" embedded onSaved={jest.fn()} onCreated={jest.fn()} onBack={jest.fn()} {...props} />
    </MemoryRouter>,
  );
  await waitFor(() => expect(screen.getByTestId("doc-file")).toBeInTheDocument());
  await act(async () => undefined);
};
const click = (role: string, name: string) =>
  act(async () => {
    fireEvent.click(screen.getByRole(role, { name }));
  });
/** 「파일」을 열어 다른 형태를 고른다 */
const change = async (name: string) => {
  await click("tab", "파일");
  await click("button", "다른 형태로");
  await click("menuitem", name);
};
const FILE_TYPE = { type: "application/octet-stream" };
const openFile = async (name: string, text = "x") => {
  const file = Object.assign(new File([text], name, FILE_TYPE), { arrayBuffer: async () => new TextEncoder().encode(text).buffer });
  await act(async () => {
    fireEvent.change(screen.getByTestId("doc-file"), { target: { files: [file] } });
  });
  await act(async () => undefined);
};
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

test("빈 새 문서는 바로 시트로 바뀌고, 저장하면 원본 파일과 글이 함께 간다", async () => {
  await open();
  await change("시트");
  expect(screen.queryByLabelText("글")).toBeNull();
  type("제목", "우리 반 예산");
  await click("button", "저장");
  await waitFor(() => expect(mockCreate).toHaveBeenCalled());
  const { data } = mockCreate.mock.calls[0][0];
  expect(data).toMatchObject({
    content: "## 시트1",
    docSource: { mode: "sheet", key: "a/posts/new.xlsx" },
    attachments: [{ key: "a/posts/new.xlsx" }],
  });
  expect((mockUpload.mock.calls[0][0].data.get("file") as File).name).toBe("우리 반 예산.xlsx");
});

test("쓰던 새 문서는 내용을 옮길지 묻고, 돌아오면 쓰던 글이 있다", async () => {
  await open();
  type("글", "| 항목 |\n| --- |\n| 간식 |");
  await change("시트");
  await click("button", "이 내용으로");
  expect(screen.getByText("시트 고치기")).toBeInTheDocument();
  await change("문서");
  expect(screen.getByLabelText("글")).toHaveValue("| 항목 |\n| --- |\n| 간식 |");
});

test("저장된 시트 문서는 시트로 열리고, 고치지 않고 저장하면 파일을 다시 올리지 않는다", async () => {
  mockPost = {
    _id: "p1",
    title: "예산",
    content: "## 예산",
    attachments: [EXTRA, SAVED],
    docSource: { mode: "sheet", key: SAVED.key },
    isDraft: true,
  };
  await open({ postId: "p1" });
  await screen.findByText("시트 고치기");
  expect(screen.queryByText("예산.xlsx")).toBeNull();
  await click("button", "저장");
  expect(mockUpload).not.toHaveBeenCalled();
  expect(mockUpdate.mock.calls[0][0].data).toMatchObject({
    content: "## 예산",
    attachments: [EXTRA, SAVED],
    docSource: { key: SAVED.key },
  });

  fireEvent.click(screen.getByText("시트 고치기"));
  await click("button", "저장");
  expect(mockUpdate.mock.calls[1][0].data).toMatchObject({ docSource: { key: "a/posts/new.xlsx" } });
  expect(mockUpdate.mock.calls[1][0].data.attachments.map((file: any) => file.key)).toEqual([EXTRA.key, "a/posts/new.xlsx"]);
});

test("저장된 문서를 시트로 바꾸면 그 문서는 두고 새 시트로 옮긴다", async () => {
  mockPost = { _id: "p1", title: "계획", content: "할 일", attachments: [], isDraft: true };
  const onStartNew = jest.fn();
  await open({ postId: "p1", onStartNew });
  await waitFor(() => expect(screen.getByLabelText("글")).toHaveValue("할 일"));
  await change("시트");
  await click("button", "이 내용으로");
  expect(onStartNew).toHaveBeenCalledWith({ importedMode: "sheet", importedMarkdown: "할 일", importedTitle: "계획" });
  expect(mockUpdate).not.toHaveBeenCalled();
});

test("쓰던 글을 홈페이지로 옮기고, 저장하면 HTML 파일과 글이 함께 간다", async () => {
  await open();
  type("글", "# 과학 탐구\n\n물의 여행");
  await change("홈페이지");
  await click("button", "이 내용으로");
  expect(screen.getByText("홈페이지 고치기")).toBeInTheDocument();
  type("제목", "탐구 소개");
  await click("button", "저장");
  await waitFor(() => expect(mockCreate).toHaveBeenCalled());
  const { data } = mockCreate.mock.calls[0][0];
  expect(data).toMatchObject({ content: "# 과학 탐구\n\n물의 여행", docSource: { mode: "site", key: "a/posts/new.xlsx" } });
  const file = mockUpload.mock.calls[0][0].data.get("file") as File;
  expect(file.name).toBe("탐구 소개.html");
  // 글 첨부로 올린 HTML이 주소로 바로 열리지 않게 한다
  expect(file.type).toBe("application/octet-stream");
});

test("고친 시트와 홈페이지를 오가도 쓰던 것이 남는다", async () => {
  await open();
  await change("시트");
  fireEvent.click(screen.getByText("시트 고치기"));
  await change("홈페이지");
  fireEvent.click(screen.getByText("홈페이지 고치기"));
  await change("시트");
  expect(screen.getByText("시트 고치기")).toBeInTheDocument();
  await change("홈페이지");
  expect(screen.getByText("홈페이지 고치기")).toBeInTheDocument();
});

test("「파일」에서 지금 것 말고 네 형태를 고르고, 홈페이지로 새 글을 쓴다", async () => {
  await open();
  await click("tab", "파일");
  await click("button", "다른 형태로");
  expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual(["시트", "발표", "한글", "홈페이지"]);
  await click("button", "다른 형태로");
  await change("홈페이지");
  type("제목", "우리 반");
  fireEvent.click(screen.getByText("홈페이지 고치기"));
  await click("button", "저장");
  await waitFor(() => expect(mockCreate).toHaveBeenCalled());
  expect(mockCreate.mock.calls[0][0].data).toMatchObject({ docSource: { mode: "site" } });
});

test("새 글을 쓰는 중에 다른 모드로 다시 열면 그 모드로 바뀌고, 쓰던 글은 문서에 남는다", async () => {
  const Move = () => {
    const navigate = useNavigate();
    return <button onClick={() => navigate("/a/s/boards/b1/create", { state: { importedMode: "sheet" } })}>초안 채우러 가기</button>;
  };
  render(
    <MemoryRouter initialEntries={["/a/s/boards/b1/create"]}>
      <Move />
      <Routes>
        <Route path="/a/s/boards/:boardId/create" element={<PostWrite />} />
      </Routes>
    </MemoryRouter>,
  );
  await waitFor(() => expect(screen.getByLabelText("글")).toBeInTheDocument());
  type("글", "쓰던 글");
  await click("button", "초안 채우러 가기");
  expect(await screen.findByText("시트 고치기")).toBeInTheDocument();
  await change("문서");
  expect(await screen.findByLabelText("글")).toHaveValue("쓰던 글");
});

test("새 문서 주소에서 처음 저장하면 쓰던 화면은 그대로 두고 주소만 바꾸며, 새 문서를 또 열면 빈 화면이다", async () => {
  const Place = () => {
    const navigate = useNavigate();
    return (
      <>
        <output data-testid="place">{useLocation().pathname}</output>
        <button onClick={() => navigate("/a/s/boards/b1/create")}>또 새 문서</button>
      </>
    );
  };
  render(
    <MemoryRouter initialEntries={["/a/s/boards/b1/create"]}>
      <Place />
      <Routes>
        <Route path="/a/s/boards/:boardId/create" element={<PostWrite />} />
        <Route path="/a/s/boards/:boardId/edit/:postId" element={<PostWrite />} />
      </Routes>
    </MemoryRouter>,
  );
  const body = await screen.findByLabelText("글");
  type("제목", "계획");
  type("글", "할 일");
  let finish: (value: unknown) => void = () => undefined;
  mockCreate.mockReturnValueOnce(new Promise((done) => (finish = done)));
  await click("button", "저장");
  type("글", "할 일과 더 쓴 것");
  await act(async () => finish({ post: { _id: "p9", revision: 0 } }));
  expect(screen.getByTestId("place")).toHaveTextContent("/a/s/boards/b1/edit/p9");
  expect(screen.getByLabelText("글")).toBe(body);
  expect(body).toHaveValue("할 일과 더 쓴 것");
  expect(window.confirm).not.toHaveBeenCalled();
  expect(window.alert).not.toHaveBeenCalled();
  expect(screen.getAllByRole("status").map((one) => one.textContent).join()).toMatch(/에 저장함/);

  await click("button", "저장");
  expect(mockUpdate.mock.calls[0][0]).toMatchObject({ params: { _id: "p9" }, data: { content: "할 일과 더 쓴 것" } });
  await click("button", "또 새 문서");
  expect(await screen.findByLabelText("글")).toHaveValue("");
});

describe("쓰는 화면에서 파일 불러오기", () => {
  const dialogButtons = () => screen.getAllByRole("button").map((item) => item.textContent);

  test("빈 새 문서에는 묻지 않고 그 형태로 열고, 저장하면 그 내용이 간다", async () => {
    await open();
    await openFile("우리 예산.xlsx");
    expect(await screen.findByText("시트 고치기")).toBeInTheDocument();
    expect(screen.getByLabelText("제목")).toHaveValue("우리 예산");
    await click("button", "저장");
  await waitFor(() => expect(mockCreate).toHaveBeenCalled());
    expect(mockCreate.mock.calls[0][0].data).toMatchObject({ content: expect.stringContaining("간식"), docSource: { mode: "sheet" } });
  });

  test("쓴 것이 있으면 바꿀지 묻고, 바꿔도 다른 형태에 쓰던 것으로 돌아갈 수 있다", async () => {
    await open();
    type("글", "쓰던 글");
    await openFile("예산.xlsx");
    expect(screen.queryByText("시트 고치기")).toBeNull();
    await click("button", "지금 내용 바꾸기");
    expect(await screen.findByText("시트 고치기")).toBeInTheDocument();
    await change("문서");
    expect(screen.getByLabelText("글")).toHaveValue("쓰던 글");
  });

  test("저장하고 새 문서로 열면, 쓰던 문서는 저장되고 연 파일로 새 문서를 시작한다", async () => {
    const onStartNew = jest.fn();
    await open({ onStartNew });
    type("제목", "계획");
    type("글", "할 일");
    await openFile("안내.md", "# 안내");
    await click("button", "저장하고 새 문서로 열기");
    expect(mockCreate.mock.calls[0][0].data).toMatchObject({ title: "계획", content: "할 일", isDraft: true });
    expect(onStartNew).toHaveBeenCalledWith({ importedMode: "document", importedMarkdown: "# 안내", importedTitle: "안내" });
  });

  test("저장된 문서에 다른 형태의 파일을 열면 그 문서는 두고 새 문서로 연다", async () => {
    mockPost = { _id: "p1", title: "계획", content: "할 일", attachments: [], isDraft: true };
    const onStartNew = jest.fn();
    await open({ postId: "p1", onStartNew });
    await openFile("예산.xlsx");
    expect(onStartNew).toHaveBeenCalledWith(expect.objectContaining({ importedMode: "sheet", importedTitle: "예산" }));
    expect(screen.getByLabelText("글")).toHaveValue("할 일");
  });

  test("저장된 시트를 연 파일로 바꾸면 새 파일을 올려 저장한다", async () => {
    mockPost = {
      _id: "p1",
      title: "예산",
      content: "## 예산",
      attachments: [SAVED],
      docSource: { mode: "sheet", key: SAVED.key },
      isDraft: true,
    };
    await open({ postId: "p1" });
    await screen.findByText("시트 고치기");
    await openFile("새 예산.xlsx");
    expect(dialogButtons()).toContain("새 문서로 열기");
    await click("button", "지금 내용 바꾸기");
    expect(screen.getByLabelText("제목")).toHaveValue("예산");
    await click("button", "저장");
    expect(mockUpdate.mock.calls[0][0].data).toMatchObject({ docSource: { key: "a/posts/new.xlsx" } });
  });

  test("편집하면 사라지는 것이 든 파일은 빈 문서에서도 먼저 알린다", async () => {
    mockLost = [{ kind: "chart", count: 2 }];
    await open();
    await openFile("예산.xlsx");
    expect(screen.getByText(/차트/)).toBeInTheDocument();
    await click("button", "지금 내용 바꾸기");
    expect(await screen.findByText("시트 고치기")).toBeInTheDocument();
  });

  test("열 수 없는 파일은 알리고 그대로 둔다", async () => {
    await open();
    type("글", "쓰던 글");
    await openFile("사진.png");
    expect(window.alert).toHaveBeenCalledWith(expect.stringContaining(".docx"));
    expect(screen.getByLabelText("글")).toHaveValue("쓰던 글");
  });
});

describe("쓰던 것을 잃지 않는다", () => {
  const SHEET = {
    _id: "p1",
    title: "예산",
    content: "## 예산",
    attachments: [SAVED],
    docSource: { mode: "sheet", key: SAVED.key },
    isDraft: true,
    revision: 3,
  };
  const hide = () =>
    act(async () => {
      jest.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
      document.dispatchEvent(new Event("visibilitychange"));
      await new Promise((done) => setTimeout(done, 10));
    });
  afterEach(() => jest.restoreAllMocks());

  test("시트를 쓰다 빈 문서로 바꿔 두어도 나갈 때 묻는다", async () => {
    const leave: { current: (() => boolean) | null } = { current: null };
    await open({ confirmLeaveRef: leave });
    await change("시트");
    fireEvent.click(screen.getByText("시트 고치기"));
    await change("문서");
    expect(screen.getByLabelText("글")).toHaveValue("");
    (window.confirm as jest.Mock).mockReturnValue(false);
    expect(leave.current!()).toBe(false);
  });

  test("저장하는 사이에 고친 글과 제목은 저장하지 않은 것으로 남는다", async () => {
    mockPost = { _id: "p1", title: "계획", content: "할 일", attachments: [], isDraft: true };
    const leave: { current: (() => boolean) | null } = { current: null };
    await open({ postId: "p1", confirmLeaveRef: leave });
    let finish: (value: unknown) => void = () => undefined;
    const slow = () => mockUpdate.mockReturnValueOnce(new Promise((done) => (finish = done)));
    const during = async (change: () => void) => {
      slow();
      await click("button", "저장");
      change();
      await act(async () => finish({ post: { revision: 2 } }));
      (window.confirm as jest.Mock).mockClear();
      leave.current!();
      expect(window.confirm).toHaveBeenCalledTimes(1);
    };
    await during(() => type("글", "할 일과 더 쓴 것"));
    await during(() => type("제목", "새 제목"));
    await click("button", "저장");
    (window.confirm as jest.Mock).mockClear();
    leave.current!();
    expect(window.confirm).not.toHaveBeenCalled();
  });

  test("새 문서를 처음 저장해도 쓰던 화면이 그대로고, 그사이 더 쓴 것은 저장하지 않은 것으로 남는다", async () => {
    const onCreated = jest.fn();
    const leave: { current: (() => boolean) | null } = { current: null };
    await open({ onCreated, confirmLeaveRef: leave });
    type("제목", "계획");
    await change("시트");
    const editor = screen.getByText("시트 고치기");
    fireEvent.click(editor);
    let finish: (value: unknown) => void = () => undefined;
    mockCreate.mockReturnValueOnce(new Promise((done) => (finish = done)));
    await click("button", "저장");
    fireEvent.click(editor);
    await act(async () => finish({ post: { _id: "p9", revision: 0 } }));
    expect(onCreated).toHaveBeenCalledWith("p9");
    expect(screen.getByText("시트 고치기")).toBe(editor);
    expect(window.alert).not.toHaveBeenCalled();
    expect(screen.getAllByRole("status").map((one) => one.textContent).join()).toMatch(/에 저장함/);
    leave.current!();
    expect(window.confirm).toHaveBeenCalledTimes(1);

    await click("button", "저장");
    expect(mockCreate).toHaveBeenCalledTimes(1);
    expect(mockUpdate.mock.calls[0][0]).toMatchObject({ params: { _id: "p9" }, data: { baseRevision: 0, docSource: { mode: "sheet" } } });
    (window.confirm as jest.Mock).mockClear();
    leave.current!();
    expect(window.confirm).not.toHaveBeenCalled();
  });

  test("「저장」을 누르면 「공개」는 그대로고, 「공개」를 누르면 그 단추가 바뀐다", async () => {
    await open();
    type("제목", "제목");
    type("글", "글");
    mockCreate.mockReturnValue(new Promise(() => undefined));
    await click("button", "저장");
    expect(screen.getByRole("button", { name: "공개" })).toBeDisabled();
    cleanup();
    await open();
    type("제목", "제목");
    type("글", "글");
    await click("button", "공개");
    expect(screen.queryByRole("button", { name: "공개" })).toBeNull();
  });

  test("새 문서를 공개하며 저장하는 동안에는 쓰는 칸을 잠근다", async () => {
    await open();
    type("제목", "제목");
    type("글", "글");
    let fail: (reason: unknown) => void = () => undefined;
    mockCreate.mockReturnValueOnce(new Promise((_done, no) => (fail = no)));
    await click("button", "공개");
    expect(screen.getByLabelText("글").closest("[inert]")).not.toBeNull();
    await act(async () => fail(new Error("끊김")));
    expect(screen.getByLabelText("글").closest("[inert]")).toBeNull();
    expect(screen.getByLabelText("글")).toHaveValue("글");
  });

  test("고친 시트를 이 기기에 남기고, 다시 열어 복원하면 이어 쓴다. 저장하면 지운다", async () => {
    mockPost = SHEET;
    await open({ postId: "p1" });
    await screen.findByText("시트 고치기");
    await hide();
    expect(mockDrafts.size).toBe(0);
    fireEvent.click(screen.getByText("시트 고치기"));
    await hide();
    expect(mockDrafts.get("post:b1-p1")).toMatchObject({ mode: "sheet", title: "예산", revision: 3 });

    cleanup();
    mockPost = { ...SHEET, revision: 5 };
    await open({ postId: "p1" });
    await screen.findByRole("button", { name: "복원" });
    await click("button", "복원");
    expect(screen.queryByRole("button", { name: "복원" })).toBeNull();
    await click("button", "저장");
    // 임시글이 시작한 판을 보내, 그사이 다른 사람이 저장했으면 서버가 알린다
    expect(mockUpdate.mock.calls[0][0].data).toMatchObject({ baseRevision: 3, docSource: { key: "a/posts/new.xlsx" } });
    expect(mockDrafts.size).toBe(0);
  });

  test("임시글을 고르기 전에 새로 쓴 것은 그것을 덮지 않는다", async () => {
    mockDrafts.set("post:b1-new", { bytes: new ArrayBuffer(1), mode: "sheet", title: "지난 것", revision: 0, savedAt: Date.now() });
    await open();
    await change("시트");
    fireEvent.click(screen.getByText("시트 고치기"));
    await hide();
    expect(mockDrafts.get("post:b1-new").title).toBe("지난 것");
    expect(mockDrafts.has("post:b1-new:next")).toBe(true);
    type("제목", "새로 쓴 것");
    await click("button", "저장");
    expect(Array.from(mockDrafts.keys())).toEqual(["post:b1-new"]);
  });

  test("편집기가 저장하지 못하는 것이 든 파일은 고치기 전에 알린다", async () => {
    mockLost = [{ kind: "chart", count: 2 }];
    mockPost = SHEET;
    const onBack = jest.fn();
    await open({ postId: "p1", onBack });
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("차트");
    fireEvent.click(within(dialog).getByRole("button", { name: "취소" }));
    expect(onBack).toHaveBeenCalled();
    expect(window.confirm).not.toHaveBeenCalled();
  });
});
