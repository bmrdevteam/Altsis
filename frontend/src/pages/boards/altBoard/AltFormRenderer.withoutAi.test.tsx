/**
 * 활동 챗봇이 닫힌 학생의 응답 화면: 챗봇 대신 교사가 적은 할 일을 보고, 필수여도 대화 없이 낸다.
 */
import { act, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import AltFormRenderer from "./AltFormRenderer";

const mockSubmit = jest.fn();
let mockForm: any;
let mockPermission: any;

jest.mock("contexts/authContext", () => {
  const auth = {
    currentUser: {
      _id: "u1",
      userId: "u1",
      userName: "학생",
      academyId: "a",
      auth: "member",
    },
    currentSchool: {
      _id: "s",
      school: "s",
      get aiConfig() {
        return { permission: mockPermission };
      },
    },
    currentRegistration: { role: "student" },
  };
  return { useAuth: () => auth };
});
jest.mock("contexts/themeContext", () => ({
  useTheme: () => ({ designStyle: "basic" }),
}));
jest.mock("hooks/useRegisterAlterSnapshot", () => ({
  __esModule: true,
  default: () => undefined,
}));
jest.mock("hooks/useRegisterAlterFormResponse", () => ({
  __esModule: true,
  default: () => undefined,
}));
jest.mock("components/markdown", () => ({
  DocumentView: () => null,
  MarkdownEditor: () => null,
  MarkdownWysiwygView: () => null,
}));
jest.mock("./FormAiChatField", () => ({
  __esModule: true,
  default: () => <div>챗봇 화면</div>,
}));
jest.mock("hooks/useAPIv2", () => {
  const api = {
    AltFormAPI: { RAltForm: () => Promise.resolve({ form: mockForm }) },
    AltSheetRowAPI: {
      RAltSheetRowMy: () => Promise.resolve({ rows: [] }),
      CAltSheetRow: (p: any) => mockSubmit(p),
    },
    ChatAPI: {},
    FileAPI: {},
    PostAPI: {},
  };
  return { __esModule: true, default: () => api, ALERT_ERROR: jest.fn() };
});

const board: any = {
  _id: "b",
  school: "s",
  creator: "t1",
  members: { groups: { student: true }, users: [] },
  writers: { groups: {}, users: [] },
};
const form = (withoutAi?: string): any => ({
  _id: "f1",
  title: "질문 만들기",
  creator: "t1",
  fields: [
    {
      _id: "q1",
      label: "챗봇",
      type: "aiChat",
      permission: "respondent",
      required: true,
      validation: { withoutAi },
    },
  ],
  settings: { allowResubmit: true },
});
const open = async () => {
  const router = createMemoryRouter([
    { path: "/", element: <AltFormRenderer board={board} formId="f1" onBack={jest.fn()} /> },
  ]);
  render(<RouterProvider router={router} />);
  await screen.findAllByText("챗봇");
};
const submit = async () => {
  const button = Array.from(document.querySelectorAll<HTMLButtonElement>(".formActionRail button")).find(
    (one) => (one.querySelector(".railActionLabel")?.textContent ?? one.textContent) === "제출",
  );
  await act(async () => button!.click());
};

beforeEach(() => {
  localStorage.clear();
  mockForm = form("종이에 질문을 다섯 개 적습니다.");
  mockPermission = {};
  mockSubmit.mockReset().mockResolvedValue({ row: { _id: "r1", form: "f1", data: {}, isDraft: false } });
  jest.spyOn(window, "alert").mockImplementation(() => {});
  jest.spyOn(window, "confirm").mockReturnValue(true);
});
afterEach(() => jest.restoreAllMocks());

test("값이 없는 학교의 학생은 챗봇을 보고, 대화하지 않으면 내지 못한다", async () => {
  await open();
  expect(screen.getByText("챗봇 화면")).toBeInTheDocument();
  expect(screen.queryByText("AI 없이 하기")).toBeNull();
  await submit();
  expect(mockSubmit).not.toHaveBeenCalled();
});

test.each([
  ["스위치를 끈 학교", { formChat: false }],
  ["예외 목록의 비허용", { formChat: true, exceptions: [{ user: "u1", userId: "u1", isAllowed: false }] }],
])("%s: 챗봇 대신 할 일을 보고 대화 없이 낸다", async (_name, permission) => {
  mockPermission = permission;
  await open();
  expect(screen.queryByText("챗봇 화면")).toBeNull();
  expect(screen.getByText("AI 없이 하기")).toBeInTheDocument();
  expect(screen.getByText("종이에 질문을 다섯 개 적습니다.")).toBeInTheDocument();
  await submit();
  expect(mockSubmit).toHaveBeenCalledTimes(1);
  expect(mockSubmit.mock.calls[0][0].data.data).toMatchObject({ q1: { withoutAi: true } });
});

test("할 일을 적지 않은 활동은 정해 둔 말을 보인다", async () => {
  mockPermission = { formChat: false };
  mockForm = form();
  await open();
  expect(screen.getByText("이 활동은 AI 없이 합니다.")).toBeInTheDocument();
});

test("교사가 AI를 불허한 활동은 학교가 챗봇을 열어 두어도 할 일을 보이고 대화 없이 낸다", async () => {
  mockPermission = { formChat: true };
  mockForm.settings.aiUse = { level: "none" };
  await open();
  expect(screen.getByText("AI 불허")).toBeInTheDocument();
  expect(screen.queryByText("챗봇 화면")).toBeNull();
  expect(screen.getByText("AI 없이 하기")).toBeInTheDocument();
  await submit();
  expect(mockSubmit).toHaveBeenCalledTimes(1);
});
