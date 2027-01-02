/** 목록에 무엇을 보이는지. 다 낸 활동에는 「응답 작성」을 두지 않고 「내 응답 보기」만 둔다. 더 낼 수 있으면 둘 다 둔다. */
import { act, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import AltFormList from "./AltFormList";

jest.mock("contexts/authContext", () => ({
  useAuth: () => ({
    currentUser: { _id: "u1", academyId: "a", auth: "member" },
    currentSchool: { _id: "s", school: "s" },
    currentRegistration: { role: "student", season: "season1" },
  }),
}));
jest.mock("contexts/themeContext", () => ({ useTheme: () => ({ designStyle: "modern", theme: "light" }) }));
jest.mock("hooks/useAPIv2", () => {
  const domain = () => new Proxy({}, { get: () => () => Promise.resolve({ rows: [], forms: [], count: 0, approvals: [] }) });
  const api = new Proxy({}, { get: () => domain() });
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

const board: any = { _id: "b1", name: "보드", school: "s", members: [{ user: "u1", role: "member" }] };
const show = async (settings: object, mine: object, canManage = false, myRole: "respondent" | null = "respondent") => {
  const form: any = { _id: "f1", title: "체험학습비", creator: "u2", isDraft: false, fields: [], settings, ...mine };
  render(
    <MemoryRouter>
      <AltFormList board={board} forms={[form]} isLoading={false} myRole={myRole} canManage={canManage} canModifyForm={() => false} onFormClick={jest.fn()} onRespondForm={jest.fn()} onViewMyResponses={jest.fn()} onViewDrafts={jest.fn()} onCreateForm={jest.fn()} onRefresh={jest.fn()} />
    </MemoryRouter>,
  );
  await act(async () => { await Promise.resolve(); });
  return { write: !!screen.queryByTitle("응답 작성"), mine: !!screen.queryByTitle("내 응답 보기"), writing: !!screen.queryByText("작성 중") };
};
const submitted = { mySubmitted: true, myResponseCount: 1, myDraftCount: 1 };

test.each([
  ["아직 내지 않았으면 쓰는 단추만", {}, {}, { write: true, mine: false, writing: false }],
  ["한 번만 내는 활동을 냈으면 내 응답만", {}, submitted, { write: false, mine: true, writing: false }],
  ["여러 번 낼 수 있으면 둘 다", { allowMultipleResponses: true }, submitted, { write: true, mine: true, writing: true }],
  ["목표만큼 냈으면 내 응답만", { allowMultipleResponses: true, requiredMode: true, requiredResponseCount: 1 }, submitted, { write: false, mine: true, writing: false }],
  ["내 응답을 보이지 않는 활동은 전처럼 쓰는 단추", { showOwnResponse: false }, submitted, { write: true, mine: false, writing: true }],
])("%s", async (_name, settings, mine, expected) => {
  expect(await show(settings, mine)).toEqual(expected);
});

const TODO = { requiredMode: true };
const empty = () => screen.queryByText("활동이 없습니다.");
test("모두 「할 일」에만 있으면 활동이 없다고 하지 않는다", async () => {
  await show(TODO, {});
  expect(empty()).toBeNull();
  expect(screen.queryByRole("heading", { name: "활동" })).toBeNull();
});
test("만들 수 있는 사람에게는 만드는 단추만 남긴다", async () => {
  await show(TODO, {}, true);
  expect(empty()).toBeNull();
  expect(screen.queryByText("0")).toBeNull();
  expect(screen.getByRole("heading", { name: "활동" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /활동 만들기/ })).toBeInTheDocument();
});

test("보드 구성원이 아닌 학교 관리자에게는 활동을 보이되 응답할 사람으로 치지 않는다", async () => {
  expect(await show(TODO, {}, true, null)).toEqual({ write: false, mine: false, writing: false });
  expect(screen.getByText("체험학습비")).toBeInTheDocument();
  expect(screen.queryByText("접근할 권한이 없습니다.")).toBeNull();
});
test("구성원도 관리자도 아니면 열리지 않는다", async () => {
  await show(TODO, {}, false, null);
  expect(screen.queryByText("체험학습비")).toBeNull();
});

test("반려돼 새로 낼 수 있으면 「제출완료」 대신 「반려」이고, 쓰는 단추와 내 응답이 함께 있다", async () => {
  expect(await show({}, { ...submitted, myDraftCount: 0, myRejected: true })).toEqual({ write: true, mine: true, writing: false });
  expect(screen.getByText("반려")).toBeInTheDocument();
  expect(screen.queryByText(/제출완료/)).toBeNull();
});
