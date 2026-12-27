/** 문서 쓰기 화면의 모드(시트·홈페이지): 저장할 때 원본 파일과 뽑은 글이 함께 가고, 저장된 문서는 다른 모드로 옮겨도 그대로다. */
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useNavigate } from "react-router-dom";
import NewPost from "../NewPost";
import PostCreate from "../PostCreate";

const mockCreate = jest.fn();
const mockUpdate = jest.fn();
const mockUpload = jest.fn();
let mockPost: any = null;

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
jest.mock("components/markdown", () => ({
  MarkdownEditor: ({ value, onChange }: any) => <textarea aria-label="글" value={value} onChange={(e) => onChange(e.target.value)} />,
}));
jest.mock("components/markdown/EmbedDialog", () => ({ __esModule: true, default: () => null }));
jest.mock("components/sheetBook/bookFile", () => {
  const { bookOfTables } = require("components/sheetBook/book");
  return {
    ...jest.requireActual("components/sheetBook/bookFile"),
    bookToFile: async (_book: unknown, name: string) => new File(["x"], name),
    bookFromBytes: async () => bookOfTables([{ name: "예산", rows: [["간식"]] }], "시트1"),
  };
});
jest.mock("components/sitePage/SiteEditor", () => {
  const { forwardRef, useImperativeHandle } = require("react");
  return {
    __esModule: true,
    default: forwardRef(({ html, onEdit }: any, ref: any) => {
      useImperativeHandle(ref, () => ({ read: async () => html }));
      return <button onClick={onEdit}>홈페이지 고치기</button>;
    }),
  };
});
jest.mock("components/sheetBook/SheetEditor", () => {
  const { forwardRef, useImperativeHandle } = require("react");
  return {
    __esModule: true,
    default: forwardRef(({ book, onEdit }: any, ref: any) => {
      useImperativeHandle(ref, () => ({ read: async () => book }));
      return <button onClick={onEdit}>시트 고치기</button>;
    }),
  };
});

const SAVED = { fileName: "예산.xlsx", fileSize: 1, key: "a/posts/old.xlsx", mimeType: "", url: "u" };
const EXTRA = { fileName: "안내.pdf", fileSize: 1, key: "a/posts/x.pdf", mimeType: "", url: "v" };

beforeEach(() => {
  mockPost = null;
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
    </MemoryRouter>
  );
  await waitFor(() => expect(screen.getByRole("tab", { name: "홈페이지" })).toBeInTheDocument());
  await act(async () => undefined);
};
const click = (role: string, name: string) =>
  act(async () => {
    fireEvent.click(screen.getByRole(role, { name }));
  });
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

test("빈 새 문서는 바로 시트로 바뀌고, 저장하면 원본 파일과 글이 함께 간다", async () => {
  await open();
  await click("tab", "시트");
  expect(screen.queryByLabelText("글")).toBeNull();
  type("제목", "우리 반 예산");
  await click("button", "저장");
  const { data } = mockCreate.mock.calls[0][0];
  expect(data).toMatchObject({ content: "## 시트1", docSource: { mode: "sheet", key: "a/posts/new.xlsx" }, attachments: [{ key: "a/posts/new.xlsx" }] });
  expect((mockUpload.mock.calls[0][0].data.get("file") as File).name).toBe("우리 반 예산.xlsx");
});

test("쓰던 새 문서는 내용을 옮길지 묻고, 돌아오면 쓰던 글이 있다", async () => {
  await open();
  type("글", "| 항목 |\n| --- |\n| 간식 |");
  await click("tab", "시트");
  await click("button", "이 내용으로");
  expect(screen.getByText("시트 고치기")).toBeInTheDocument();
  await click("tab", "문서");
  expect(screen.getByLabelText("글")).toHaveValue("| 항목 |\n| --- |\n| 간식 |");
});

test("저장된 시트 문서는 시트로 열리고, 고치지 않고 저장하면 파일을 다시 올리지 않는다", async () => {
  mockPost = { _id: "p1", title: "예산", content: "## 예산", attachments: [EXTRA, SAVED], docSource: { mode: "sheet", key: SAVED.key }, isDraft: true };
  await open({ postId: "p1" });
  await screen.findByText("시트 고치기");
  expect(screen.queryByText("예산.xlsx")).toBeNull();
  await click("button", "저장");
  expect(mockUpload).not.toHaveBeenCalled();
  expect(mockUpdate.mock.calls[0][0].data).toMatchObject({ content: "## 예산", attachments: [EXTRA, SAVED], docSource: { key: SAVED.key } });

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
  await click("tab", "시트");
  await click("button", "이 내용으로");
  expect(onStartNew).toHaveBeenCalledWith({ importedMode: "sheet", importedMarkdown: "할 일", importedTitle: "계획" });
  expect(mockUpdate).not.toHaveBeenCalled();
});

test("쓰던 글을 홈페이지로 옮기고, 저장하면 HTML 파일과 글이 함께 간다", async () => {
  await open();
  type("글", "# 과학 탐구\n\n물의 여행");
  await click("tab", "홈페이지");
  await click("button", "이 내용으로");
  expect(screen.getByText("홈페이지 고치기")).toBeInTheDocument();
  type("제목", "탐구 소개");
  await click("button", "저장");
  const { data } = mockCreate.mock.calls[0][0];
  expect(data).toMatchObject({ content: "# 과학 탐구\n\n물의 여행", docSource: { mode: "site", key: "a/posts/new.xlsx" } });
  const file = mockUpload.mock.calls[0][0].data.get("file") as File;
  expect(file.name).toBe("탐구 소개.html");
  // 글 첨부로 올린 HTML이 주소로 바로 열리지 않게 한다
  expect(file.type).toBe("application/octet-stream");
});

test("고친 시트와 홈페이지를 오가도 쓰던 것이 남는다", async () => {
  await open();
  await click("tab", "시트");
  fireEvent.click(screen.getByText("시트 고치기"));
  await click("tab", "홈페이지");
  fireEvent.click(screen.getByText("홈페이지 고치기"));
  await click("tab", "시트");
  expect(screen.getByText("시트 고치기")).toBeInTheDocument();
  await click("tab", "홈페이지");
  expect(screen.getByText("홈페이지 고치기")).toBeInTheDocument();
});

test("네 모드를 고르고, 홈페이지로 새 글을 쓴다", async () => {
  await open();
  expect(screen.getAllByRole("tab").map((item) => item.textContent)).toEqual(["문서", "시트", "발표", "홈페이지"]);
  await click("tab", "홈페이지");
  type("제목", "우리 반");
  fireEvent.click(screen.getByText("홈페이지 고치기"));
  await click("button", "저장");
  expect(mockCreate.mock.calls[0][0].data).toMatchObject({ docSource: { mode: "site" } });
});

test("새 글을 쓰는 중에 다른 모드로 다시 열면 그 모드로 바뀌고, 쓰던 글은 문서 탭에 남는다", async () => {
  const Move = () => {
    const navigate = useNavigate();
    return <button onClick={() => navigate("/a/s/boards/b1/create", { state: { importedMode: "sheet" } })}>초안 채우러 가기</button>;
  };
  render(
    <MemoryRouter initialEntries={["/a/s/boards/b1/create"]}>
      <Move />
      <Routes>
        <Route path="/a/s/boards/:boardId/create" element={<NewPost />} />
      </Routes>
    </MemoryRouter>
  );
  await waitFor(() => expect(screen.getByLabelText("글")).toBeInTheDocument());
  type("글", "쓰던 글");
  await click("button", "초안 채우러 가기");
  expect(await screen.findByText("시트 고치기")).toBeInTheDocument();
  await click("tab", "문서");
  expect(await screen.findByLabelText("글")).toHaveValue("쓰던 글");
});
