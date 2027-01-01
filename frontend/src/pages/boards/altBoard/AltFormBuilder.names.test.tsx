/** 활동 편집: 첫 저장 뒤에도 「저장」·「공개」의 자리가 그대로이고, 고르는 칸에 이름이 있다. */
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import AltFormBuilder from "./AltFormBuilder";

// jsdom에는 randomUUID가 없다
let made = 0;
Object.defineProperty(globalThis, "crypto", { value: { randomUUID: () => `id-${(made += 1)}` }, configurable: true });

const mockCreate = jest.fn();
const mockSave = jest.fn();
jest.mock("contexts/authContext", () => ({
  useAuthMaybe: () => null,
  useAuth: () => ({ currentUser: { _id: "u1", userId: "me", userName: "나" }, currentSchool: { _id: "s", school: "s" }, currentSeason: null, currentRegistration: null }),
}));
jest.mock("contexts/themeContext", () => ({ useTheme: () => ({ designStyle: "modern", theme: "light" }) }));
jest.mock("hooks/useRegisterAlterActivity", () => ({ __esModule: true, default: () => undefined }));
jest.mock("components/markdown", () => ({ __esModule: true, MarkdownEditor: () => null }));
jest.mock("hooks/useAPIv2", () => {
  const domain = new Proxy({}, { get: (_t, name) => (name === "CAltForm" ? (props: unknown) => mockCreate(props) : name === "UAltForm" ? (props: unknown) => mockSave(props) : async () => ({ users: [], forms: [], total: 0, submitted: [], unsubmitted: [] })) });
  const api = new Proxy({}, { get: () => domain });
  return { __esModule: true, ALERT_ERROR: jest.fn(), default: () => api };
});

const board: any = { _id: "b1", name: "교무", circulationCandidates: [], school: "s" };
const open = () => render(<RouterProvider router={createMemoryRouter([{ path: "*", element: <AltFormBuilder board={board} onBack={jest.fn()} /> }])} />);
const saveRow = () => within(screen.getByRole("toolbar", { name: "저장" })).getAllByRole("button").map((button) => button.textContent);

test("첫 저장 뒤 「삭제」가 생겨도 「저장」·「공개」는 오른쪽 끝 그 자리다", async () => {
  mockCreate.mockResolvedValue({ form: { _id: "f1", title: "새 활동", fields: [], settings: {}, isPublished: false } });
  jest.spyOn(window, "alert").mockImplementation(() => undefined);
  open();
  fireEvent.change(screen.getAllByRole("textbox")[0], { target: { value: "새 활동" } });
  expect(saveRow()).toEqual(["저장", "공개"]);
  fireEvent.click(within(screen.getByRole("toolbar", { name: "저장" })).getByText("저장"));
  await waitFor(() => expect(saveRow()).toEqual(["삭제", "저장", "공개"]));
});

test("저장·공개와 상태는 제목보다 위, 화면에 붙는 머리 줄에 있다", () => {
  open();
  const bar = screen.getByRole("toolbar", { name: "저장" }).parentElement as HTMLElement;
  expect(bar).toHaveClass("head");
  expect(within(bar).getByRole("button", { name: /활동/ })).toBeTruthy();
  expect(bar.compareDocumentPosition(screen.getAllByRole("textbox")[0]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

test("항목의 종류·입력자와 시작일·마감일 칸에 이름이 있다", () => {
  open();
  fireEvent.click(screen.getByRole("button", { name: "항목 추가" }));
  expect(screen.getByRole("combobox", { name: "항목 종류" })).toBeInTheDocument();
  expect(screen.getByRole("combobox", { name: "입력하는 사람" })).toBeInTheDocument();
  fireEvent.click(screen.getAllByText("설정", { selector: "button" }).slice(-1)[0]);
  expect(screen.getByLabelText("시작일")).toHaveAttribute("type", "datetime-local");
  expect(screen.getByLabelText("마감일")).toHaveAttribute("type", "datetime-local");
});

test("시작이 마감보다 늦으면 까닭을 알리고 저장하지 않는다. 비우면 비운 것을 보낸다", async () => {
  mockCreate.mockReset().mockResolvedValue({ form: { _id: "f1" } });
  const alert = jest.spyOn(window, "alert").mockImplementation(() => undefined);
  open();
  fireEvent.change(screen.getAllByRole("textbox")[0], { target: { value: "새 활동" } });
  fireEvent.click(screen.getAllByText("설정", { selector: "button" }).slice(-1)[0]);
  fireEvent.change(screen.getByLabelText("시작일"), { target: { value: "2026-12-31T09:00" } });
  fireEvent.change(screen.getByLabelText("마감일"), { target: { value: "2026-12-01T09:00" } });
  const save = () => fireEvent.click(within(screen.getByRole("toolbar", { name: "저장" })).getByText("저장"));
  save();
  expect(alert).toHaveBeenCalledWith("시작 시각이 마감 시각보다 앞서야 합니다.");
  expect(mockCreate).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText("마감일"), { target: { value: "" } });
  save();
  await waitFor(() => expect(mockCreate).toHaveBeenCalled());
  expect(mockCreate.mock.calls[0][0].data.settings).toMatchObject({ openAt: expect.any(String), closeAt: null });
});

test("퀴즈 모드면 배점과 정답이 고급 설정을 열지 않아도 보이고, 정답을 고르면 빈 배점이 1점이 된다", () => {
  open();
  fireEvent.click(screen.getByRole("button", { name: "항목 추가" }));
  fireEvent.change(screen.getByRole("combobox", { name: "항목 종류" }), { target: { value: "radio" } });
  expect(screen.queryByRole("spinbutton", { name: "배점" })).toBeNull();
  fireEvent.click(screen.getAllByText("설정", { selector: "button" }).slice(-1)[0]);
  fireEvent.click(screen.getByRole("switch", { name: "퀴즈 모드" }));
  fireEvent.click(screen.getAllByText("양식", { selector: "button" })[0]);
  const points = () => screen.getByRole("spinbutton", { name: "배점" });
  const answer = screen.getByRole("combobox", { name: "정답" });
  expect(points()).toHaveValue(null);
  fireEvent.change(answer, { target: { value: (answer as HTMLSelectElement).options[1].value } });
  expect(points()).toHaveValue(1);
  fireEvent.change(points(), { target: { value: "0" } });
  expect(points()).toHaveValue(0);
  fireEvent.change(points(), { target: { value: "5" } });
  fireEvent.click(screen.getByTitle(/접/));
  expect(screen.getByText("5점")).toBeInTheDocument();
});

test("공개한 활동에서 「제출현황」을 누르면 창이 열린다(설정을 넘기지 않아 화면 전체가 멈췄다)", async () => {
  const form = { _id: "f1", title: "새 활동", fields: [], settings: { quizMode: true }, isDraft: false };
  mockCreate.mockReset().mockResolvedValue({ form });
  mockSave.mockReset().mockResolvedValue({ form });
  jest.spyOn(window, "alert").mockImplementation(() => undefined);
  open();
  fireEvent.change(screen.getAllByRole("textbox")[0], { target: { value: "새 활동" } });
  fireEvent.click(within(screen.getByRole("toolbar", { name: "저장" })).getByText("공개"));
  fireEvent.click(await screen.findByTitle("제출현황"));
  expect(await screen.findByText(/^미제출/)).toBeInTheDocument();
});
