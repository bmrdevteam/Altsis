/** 에디터 칸에 쓴 답은 저장·제출해야 남는다. 그 전에는 「이 브라우저에 저장됨」이라고 하지 않는다. */
import { fireEvent, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import AltFormRenderer from "./AltFormRenderer";

jest.mock("contexts/authContext", () => {
  const auth = {
    currentUser: { _id: "u1", userId: "u1", userName: "교사", academyId: "a", auth: "member" },
    currentSchool: { _id: "s", school: "s" },
    currentRegistration: { role: "teacher" },
  };
  return { useAuth: () => auth };
});
jest.mock("contexts/themeContext", () => ({ useTheme: () => ({ designStyle: "basic" }) }));
jest.mock("hooks/useRegisterAlterSnapshot", () => ({ __esModule: true, default: () => undefined }));
jest.mock("hooks/useRegisterAlterFormResponse", () => ({ __esModule: true, default: () => undefined }));
jest.mock("./FormAiChatField", () => ({ __esModule: true, default: () => null }));
jest.mock("components/markdown", () => ({
  DocumentView: () => null,
  MarkdownEditor: ({ value, onChange, onUserEdit }: any) => (
    <textarea
      aria-label="문서"
      value={value}
      onChange={(e) => {
        onUserEdit();
        onChange(e.target.value);
      }}
    />
  ),
}));
jest.mock("hooks/useAPIv2", () => {
  const field = (_id: string, type: string, validation = {}) => ({ _id, label: _id, type, permission: "respondent", validation });
  const form = { _id: "f1", title: "보고서", creator: "u1", fields: [field("q1", "text"), field("q2", "file", { editor: "free" }), field("읽었습니다", "checkbox")], settings: {} };
  const api = {
    AltFormAPI: { RAltForm: () => Promise.resolve({ form }) },
    AltSheetRowAPI: { RAltSheetRowMy: () => Promise.resolve({ rows: [] }) },
    ChatAPI: {},
    FileAPI: {},
    PostAPI: {},
  };
  return { __esModule: true, default: () => api, ALERT_ERROR: jest.fn() };
});

const board: any = { _id: "b", school: "s", creator: "u1", members: { groups: {}, users: [] }, writers: { groups: {}, users: [] } };

test("글 칸만 쓰면 브라우저에 저장됐다고 하고, 에디터 칸을 쓰면 작성 중이라고 한다", async () => {
  localStorage.clear();
  const router = createMemoryRouter([{ path: "/", element: <AltFormRenderer board={board} formId="f1" onBack={jest.fn()} /> }]);
  render(<RouterProvider router={router} />);
  fireEvent.click(await screen.findByRole("button", { name: "문서" }));
  const editor = await screen.findByLabelText("문서");
  const plain = screen.getAllByRole("textbox").find((box) => box !== editor)!;
  fireEvent.change(plain, { target: { value: "가" } });
  expect(screen.getByText(/이 브라우저에 저장됨/)).toBeInTheDocument();
  fireEvent.change(editor, { target: { value: "나" } });
  expect(screen.queryByText(/이 브라우저에 저장됨/)).toBeNull();
  expect(screen.getByText("새 응답을 작성 중입니다.")).toBeInTheDocument();
});

test("보기 없는 체크 칸은 누르는 네모로 보인다(글 상자가 아니다)", async () => {
  localStorage.clear();
  const router = createMemoryRouter([{ path: "/", element: <AltFormRenderer board={board} formId="f1" onBack={jest.fn()} /> }]);
  render(<RouterProvider router={router} />);
  const tick = await screen.findByRole("checkbox", { name: "예" });
  fireEvent.click(tick);
  expect(tick).toBeChecked();
});
