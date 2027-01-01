/** 목록의 「공개」도 편집 화면과 같이 채점에서 빠지는 문항을 짚고 나서 공개한다 */
import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import AltFormList from "./AltFormList";

const mockUpdate = jest.fn();
jest.mock("contexts/authContext", () => ({
  useAuth: () => ({
    currentUser: { _id: "u1", academyId: "a", auth: "member" },
    currentSchool: { _id: "s", school: "s" },
    currentRegistration: { role: "teacher", season: "season1" },
  }),
}));
jest.mock("contexts/themeContext", () => ({ useTheme: () => ({ designStyle: "modern", theme: "light" }) }));
jest.mock("hooks/useAPIv2", () => {
  const domain = new Proxy({}, { get: (_t, name) => (name === "UAltForm" ? (props: unknown) => mockUpdate(props) : () => Promise.resolve({ rows: [], forms: [], count: 0, approvals: [] })) });
  const api = new Proxy({}, { get: () => domain });
  return { __esModule: true, default: () => api, ALERT_ERROR: jest.fn() };
});
jest.mock("hooks/useAppPrefix", () => ({ useAppPrefix: () => "" }));
jest.mock("./PendingApprovalsPanel", () => {
  const { useEffect } = jest.requireActual("react");
  return {
    __esModule: true,
    default: ({ onSettled }: { onSettled?: () => void }) => {
      useEffect(() => onSettled?.(), [onSettled]);
      return null;
    },
  };
});

const board: any = { _id: "b1", name: "보드", school: "s", members: [{ user: "u1", role: "admin" }] };
const publish = async (field: object) => {
  const form: any = { _id: "f1", title: "지리 퀴즈", creator: "u1", isDraft: true, fields: [{ _id: "q1", label: "수도", type: "radio", permission: "respondent", ...field }], settings: { quizMode: true } };
  render(
    <MemoryRouter>
      <AltFormList board={board} forms={[form]} isLoading={false} myRole="admin" canManage canModifyForm={() => true} onFormClick={jest.fn()} onRespondForm={jest.fn()} onCreateForm={jest.fn()} onRefresh={jest.fn()} />
    </MemoryRouter>,
  );
  fireEvent.click(await screen.findByTitle("더보기"));
  await act(async () => { fireEvent.click(screen.getByText("공개")); });
};
const confirm = jest.spyOn(window, "confirm");
beforeEach(() => mockUpdate.mockClear());

test("배점이 빈 문항을 짚고, 그만두면 공개하지 않는다", async () => {
  confirm.mockReturnValue(false);
  await publish({ correctAnswer: "서울", points: 0 });
  expect(confirm).toHaveBeenCalledWith("정답은 있는데 배점이 없는 문항: 수도\n이 문항은 채점하지 않습니다. 공개할까요?");
  expect(mockUpdate).not.toHaveBeenCalled();
});

test("빠지는 문항이 없으면 묻지 않고 공개한다", async () => {
  confirm.mockClear();
  await publish({ correctAnswer: "서울", points: 5 });
  expect(confirm).not.toHaveBeenCalled();
  expect(mockUpdate).toHaveBeenCalledWith({ params: { _id: "f1" }, data: { isDraft: false } });
});
