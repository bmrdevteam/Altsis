/**
 * 퀴즈의 시험: 시작을 눌러야 문항이 열리고, 메뉴를 덮은 화면에서 한 문항씩 풀어 한 번 낸다.
 * 시간이 끝나면 쓴 데까지 저절로 낸다.
 */
import { act, fireEvent, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import AltFormRenderer from "./AltFormRenderer";

const mockApi = {
  RQuizExam: jest.fn(),
  CQuizExamStart: jest.fn(),
  UQuizExamAnswers: jest.fn(),
  CQuizExamLeave: jest.fn(),
  CQuizExamFinish: jest.fn(),
};
let mockForm: any;
let mockRows: any[];

jest.mock("hooks/useQuizExamAPI", () => ({ __esModule: true, default: () => mockApi }));
jest.mock("contexts/authContext", () => {
  const auth = {
    currentUser: { _id: "u1", userId: "u1", userName: "강도윤", academyId: "a", auth: "member" },
    currentSchool: { _id: "s", school: "s" },
    currentRegistration: { role: "student" },
  };
  return { useAuth: () => auth };
});
jest.mock("contexts/themeContext", () => ({ useTheme: () => ({ designStyle: "basic" }) }));
jest.mock("hooks/useRegisterAlterSnapshot", () => ({ __esModule: true, default: () => undefined }));
jest.mock("hooks/useRegisterAlterFormResponse", () => ({ __esModule: true, default: () => undefined }));
jest.mock("components/markdown", () => ({ DocumentView: () => null, MarkdownEditor: () => null, MarkdownWysiwygView: () => null }));
jest.mock("./FormAiChatField", () => ({ __esModule: true, default: () => null }));
jest.mock("hooks/useAPIv2", () => {
  const api = {
    AltFormAPI: { RAltForm: () => Promise.resolve({ form: mockForm }) },
    AltSheetRowAPI: { RAltSheetRowMy: () => Promise.resolve({ rows: mockRows }) },
    ChatAPI: {},
    FileAPI: {},
    PostAPI: {},
  };
  return { __esModule: true, default: () => api, ALERT_ERROR: jest.fn() };
});

const board: any = { _id: "b", school: "s", creator: "t1", members: { groups: { student: true }, users: [] }, writers: { groups: {}, users: [] } };
const FIELDS = [
  { _id: "q1", label: "양분을 만드는 일", type: "text", permission: "respondent", points: 10, required: true },
  { _id: "q2", label: "공기가 드나드는 곳", type: "text", permission: "respondent", points: 10 },
];
const exam = { enabled: true, minutes: 40, oneByOne: true, logLeave: true, blockCopy: true, alterOff: true, shuffleQuestions: false, shuffleOptions: false };
const formOf = (fields: any[]): any => ({
  _id: "f1",
  title: "식물의 한살이 단원 평가",
  creator: "t1",
  fields,
  settings: { allowResubmit: false, quizMode: true, quizSettings: { scoreReveal: "afterGrading", answerReveal: "never", showWrongMarks: true, exam } },
});
const answer = (stage: string, over = {}, row: any = null) => ({
  exam: { stage, now: new Date().toISOString(), endsAt: null, minutes: 40, questionCount: 2, seed: 3, ...over },
  form: formOf(stage === "active" ? FIELDS : []),
  row,
});
const active = (over = {}) => answer("active", over, { _id: "r1", form: "f1", data: {}, isDraft: true, _updatedAt: "2026-12-28T00:00:00.000Z" });
const settle = () => act(async () => { await Promise.resolve(); });

const open = async () => {
  const router = createMemoryRouter([{ path: "/", element: <AltFormRenderer board={board} formId="f1" onBack={jest.fn()} /> }]);
  render(<RouterProvider router={router} />);
  await settle();
  await settle();
};

beforeEach(() => {
  jest.useFakeTimers();
  Object.values(mockApi).forEach((fn) => fn.mockReset().mockResolvedValue({}));
  mockForm = formOf([]);
  mockRows = [];
});
afterEach(() => {
  jest.useRealTimers();
});

test("시작을 눌러야 문항이 열리고, 필수를 비우면 그 문항으로 가며, 확인하고 낸다", async () => {
  mockApi.RQuizExam.mockResolvedValue(answer("ready"));
  mockApi.CQuizExamStart.mockResolvedValue(active());
  await open();
  expect(screen.queryByText("양분을 만드는 일")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "시작" }));
  await settle();

  expect(screen.getByText("양분을 만드는 일")).toBeTruthy();
  expect(screen.queryByText("공기가 드나드는 곳")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "다음" }));
  fireEvent.click(screen.getByRole("button", { name: "제출" }));
  await settle();
  expect(screen.getByText("양분을 만드는 일")).toBeTruthy();
  expect(mockApi.CQuizExamFinish).not.toHaveBeenCalled();

  fireEvent.change(screen.getByRole("textbox"), { target: { value: "광합성" } });
  await act(async () => { jest.advanceTimersByTime(1500); });
  expect(mockApi.UQuizExamAnswers).toHaveBeenCalledWith({ params: { form: "f1" }, data: { data: expect.objectContaining({ q1: "광합성" }) } });

  fireEvent.click(screen.getByRole("button", { name: "제출" }));
  await settle();
  const submits = screen.getAllByRole("button", { name: "제출" });
  fireEvent.click(submits[submits.length - 1]);
  await settle();
  expect(mockApi.CQuizExamFinish).toHaveBeenCalledWith({ params: { form: "f1" }, data: { data: expect.objectContaining({ q1: "광합성" }), timeUp: false } });
  expect(screen.queryByText("양분을 만드는 일")).toBeNull();
});

test("시간이 끝나면 쓴 데까지 저절로 한 번 낸다", async () => {
  mockApi.RQuizExam.mockResolvedValue(active({ endsAt: new Date(Date.now() + 5000).toISOString() }));
  await open();
  expect(screen.getByRole("timer").textContent).toContain("00:05");
  await act(async () => { jest.advanceTimersByTime(6000); });
  await settle();
  expect(mockApi.CQuizExamFinish).toHaveBeenCalledTimes(1);
  expect(mockApi.CQuizExamFinish.mock.calls[0][0].data.timeUp).toBe(true);
  expect(screen.getByText("시간이 끝나 제출되었습니다")).toBeTruthy();
});

test("끊긴 동안 쓴 답은 저장 안 됨으로 알리고, 이어지면 다시 저장한다", async () => {
  mockApi.RQuizExam.mockResolvedValue(active());
  await open();
  mockApi.UQuizExamAnswers.mockRejectedValueOnce(new Error("offline"));
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "광합성" } });
  await act(async () => { jest.advanceTimersByTime(1500); });
  await settle();
  expect(screen.getByText("저장 안 됨")).toBeTruthy();
  await act(async () => { jest.advanceTimersByTime(5000); });
  await settle();
  expect(screen.queryByText("저장 안 됨")).toBeNull();
});

test("시험 화면에서 나가고 돌아온 것을 알리고, 복사를 막는다", async () => {
  mockApi.RQuizExam.mockResolvedValue(active());
  const focus = jest.spyOn(document, "hasFocus").mockReturnValue(true);
  await open();
  focus.mockReturnValue(false);
  fireEvent.blur(window);
  await act(async () => { jest.advanceTimersByTime(100); });
  focus.mockReturnValue(true);
  fireEvent.focus(window);
  await act(async () => { jest.advanceTimersByTime(100); });
  const calls = mockApi.CQuizExamLeave.mock.calls.map(([arg]: any[]) => arg.data.away);
  expect(calls.slice(-2)).toEqual([true, false]);
  expect(fireEvent.copy(screen.getByText("양분을 만드는 일"))).toBe(false);
  focus.mockRestore();
});

test("낸 시험은 다시 시작할 수 없다", async () => {
  mockApi.RQuizExam.mockResolvedValue(answer("done", { submittedBy: "time" }));
  await open();
  expect(screen.getByText("시간이 끝나 제출되었습니다")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "시작" })).toBeNull();
});

test("여럿 고르는 문항은 보기가 바로 보이고, 찾기·전체 선택은 없다", async () => {
  const many = { _id: "q3", label: "물의 순환에 드는 것", type: "multiSelect", permission: "respondent", points: 3, options: ["증발", "강수", "연소"] };
  const now = active();
  mockApi.RQuizExam.mockResolvedValue({ ...now, form: formOf([many]) });
  await open();
  fireEvent.click(screen.getByRole("checkbox", { name: "증발" }));
  expect((screen.getByRole("checkbox", { name: "증발" }) as HTMLInputElement).checked).toBe(true);
  expect(screen.getAllByRole("checkbox")).toHaveLength(3);
  expect(screen.queryByRole("searchbox")).toBeNull();
  expect(screen.queryByRole("textbox")).toBeNull();
});

test("한 문항씩 풀 때 앞 문항의 읽을거리를 뒤 문항에서도 펴 볼 수 있다", async () => {
  const passage = { _id: "p1", label: "읽을거리", type: "content", permission: "respondent", content: "글" };
  mockApi.RQuizExam.mockResolvedValue({ ...active(), form: formOf([passage, ...FIELDS]) });
  await open();
  expect(screen.getByText("읽을거리").tagName).toBe("STRONG");
  fireEvent.click(screen.getByRole("button", { name: "다음" }));
  expect(screen.getByText("읽을거리").tagName).toBe("SUMMARY");
  expect(screen.getByRole("group", { name: /공기가 드나드는 곳/ })).toBeTruthy();
});
