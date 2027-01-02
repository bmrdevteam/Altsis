/** 반려된 응답과 다시 낸 응답을 같은 분에 내면 목차 이름이 같아진다. 꼬리표로 가른다. */
import { render, screen, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import AltFormRenderer from "./AltFormRenderer";

const approval = (overallStatus: string, status: string) => ({
  version: 2,
  overallStatus,
  currentStep: 0,
  steps: [
    { label: "1차 승인", approver: { _id: "u2", name: "승인자" }, status },
  ],
});
const row = (_id: string, ap: unknown) => ({
  _id,
  form: "f1",
  isDraft: false,
  data: { q1: "글", ap },
  _submittedAt: "2027-01-02T08:26:00.000Z",
  _updatedAt: "2027-01-02T08:26:00.000Z",
});
const mockRows = [
  row("r1", approval("rejected", "rejected")),
  row("r2", approval("pending", "pending")),
];
const mockForm = {
  _id: "f1",
  title: "신청서",
  creator: "u2",
  fields: [
    { _id: "q1", label: "감상", type: "text", permission: "respondent" },
    { _id: "ap", label: "결재", type: "approval", permission: "respondent" },
  ],
  settings: { allowResubmit: true },
};

jest.mock("contexts/authContext", () => {
  const auth = {
    currentUser: {
      _id: "u1",
      userId: "u1",
      userName: "교사",
      academyId: "a",
      auth: "member",
    },
    currentSchool: { _id: "s", school: "s" },
    currentRegistration: { role: "teacher" },
  };
  return { useAuth: () => auth };
});
jest.mock("contexts/themeContext", () => ({
  useTheme: () => ({ designStyle: "modern" }),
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
  default: () => null,
}));
jest.mock("hooks/useAPIv2", () => {
  const api = {
    AltFormAPI: {
      RAltForm: () => Promise.resolve({ form: mockForm }),
      RSchoolApprovers: () => Promise.resolve({ users: [] }),
    },
    AltSheetRowAPI: {
      RAltSheetRowMy: () => Promise.resolve({ rows: mockRows }),
    },
    ChatAPI: {},
    FileAPI: {},
    PostAPI: {},
  };
  return { __esModule: true, default: () => api, ALERT_ERROR: jest.fn() };
});

test("응답 목차에서 반려된 응답에는 「반려」, 나머지에는 「제출」이 붙는다", async () => {
  const board: any = {
    _id: "b",
    school: "s",
    creator: "u1",
    members: { groups: {}, users: [] },
    writers: { groups: {}, users: [] },
  };
  const router = createMemoryRouter([
    {
      path: "/",
      element: <AltFormRenderer board={board} formId="f1" onBack={jest.fn()} />,
    },
  ]);
  render(<RouterProvider router={router} />);
  const outline = (
    await screen.findAllByRole("navigation", { name: "응답 목차" })
  )[0];
  const items = within(outline).getAllByRole("button", { name: /제출/ });
  const tags = items.map((item) => item.lastElementChild?.textContent);
  expect(tags.filter((tag) => tag === "반려")).toHaveLength(1);
  expect(tags.filter((tag) => tag === "제출")).toHaveLength(1);
});
