/**
 * 새 디자인은 넓은 화면에서 탭 줄을 숨기고 왼쪽 목차를 쓴다.
 * 그 목차에서도 「출력 양식」을 열 수 있고, 꽂을 것 목록이 목차 안에 나와야 한다.
 */
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import AltFormBuilder from "../AltFormBuilder";

jest.mock("contexts/authContext", () => {
  const auth = {
    currentUser: { _id: "u1", userId: "u1", userName: "교사", academyId: "a", auth: "member" },
    currentSchool: { _id: "s", school: "s" },
    currentRegistration: { role: "teacher" },
  };
  return { useAuth: () => auth };
});
jest.mock("contexts/themeContext", () => ({ useTheme: () => ({ designStyle: "modern" }) }));
jest.mock("hooks/useRegisterAlterActivity", () => ({ __esModule: true, default: () => undefined }));
jest.mock("components/markdown", () => ({
  MarkdownEditor: () => null,
  MarkdownWysiwygView: () => null,
}));
jest.mock("hooks/useAPIv2", () => {
  const form = {
    _id: "f1",
    title: "지출 품의",
    description: "",
    creator: "u1",
    fields: [{ _id: "q1", label: "구매처", type: "text", permission: "respondent" }],
    settings: {},
    output: { content: '<span data-output="field:q1">구매처</span>' },
  };
  const api = {
    AltFormAPI: { RAltForm: () => Promise.resolve({ form }), RAltForms: () => Promise.resolve({ forms: [] }) },
    BoardAPI: { RBoardMemberList: () => Promise.resolve({ members: [] }) },
    FileAPI: {},
    PostAPI: {},
  };
  return { __esModule: true, default: () => api, ALERT_ERROR: jest.fn() };
});

const board: any = {
  _id: "b",
  school: "s",
  creator: "u1",
  members: { groups: {}, users: [] },
  writers: { groups: {}, users: [] },
};

test("새 디자인의 목차에서 출력 양식을 열면 꽂을 것이 목차 안에 나온다", async () => {
  window.matchMedia = ((query: string) => ({
    matches: true,
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  })) as any;
  const router = createMemoryRouter([
    { path: "/", element: <AltFormBuilder board={board} formId="f1" onBack={jest.fn()} /> },
  ]);
  render(<RouterProvider router={router} />);
  await waitFor(() => expect(document.querySelector(".builderOutline")).not.toBeNull());
  const outline = within(document.querySelector(".builderOutline") as HTMLElement);
  fireEvent.click(outline.getByRole("button", { name: "출력 양식" }));
  await waitFor(() =>
    expect(outline.getByRole("button", { name: "구매처" })).toHaveAttribute("data-placed")
  );
  expect(screen.getByRole("button", { name: "자동 만들기" })).toBeInTheDocument();
});

test("설정에서 켜야 출력 양식이 보인다. 끄면 사라지고, 다시 켜면 고치던 문서가 돌아온다", async () => {
  const confirm = jest.spyOn(window, "confirm").mockReturnValue(true);
  const router = createMemoryRouter([
    { path: "/", element: <AltFormBuilder board={board} formId="f1" onBack={jest.fn()} /> },
  ]);
  render(<RouterProvider router={router} />);
  fireEvent.click(await screen.findByRole("tab", { name: "설정" }));
  const toggle = () => screen.getByRole("switch", { name: "출력 양식" });
  expect(toggle()).toBeChecked();
  fireEvent.click(toggle());
  expect(confirm).toHaveBeenCalled();
  expect(screen.queryByRole("tab", { name: "출력 양식" })).toBeNull();
  fireEvent.click(toggle());
  fireEvent.click(screen.getByRole("tab", { name: "출력 양식" }));
  expect(screen.getByRole("button", { name: "자동 만들기" })).toBeInTheDocument();
});
