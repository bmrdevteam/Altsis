/** 응답 화면의 자리: 고르기 전에 마감과 남은 자리가 보이고, 내는 사이에 차면 화면에 알린다. */
import { act, fireEvent, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import AltFormRenderer from "./AltFormRenderer";

const mockSubmit = jest.fn();
const mockOptions = jest.fn();
const mockCombos = jest.fn();
const mockAlert = jest.fn();
let mockForm: any;

jest.mock("contexts/authContext", () => {
  const auth = { currentUser: { _id: "u1", userId: "u1", userName: "학생", academyId: "a", auth: "member" }, currentSchool: { _id: "s", school: "s" }, currentRegistration: { role: "student" } };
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
    AltSheetRowAPI: {
      RAltSheetRowMy: () => Promise.resolve({ rows: [] }),
      CAltSheetRow: (p: any) => mockSubmit(p),
      RAltSheetRowAvailableOptions: (p: any) => mockOptions(p),
      RAltSheetRowAvailableCombinations: (p: any) => mockCombos(p),
    },
    ChatAPI: {},
    FileAPI: {},
    PostAPI: {},
  };
  return { __esModule: true, default: () => api, ALERT_ERROR: (err: any) => mockAlert(err) };
});

const dup = (mode: string, allowedCount: number) => ({ enabled: true, mode, allowedCount });
const formOf = (fields: any[]) => ({ _id: "f1", title: "신청", creator: "t1", settings: {}, fields: fields.map((one) => ({ permission: "respondent", ...one })) });
const board: any = { _id: "b", school: "s", creator: "t1", members: { groups: { student: true }, users: [] }, writers: { groups: {}, users: [] } };

const open = async () => {
  const router = createMemoryRouter([{ path: "/", element: <AltFormRenderer board={board} formId="f1" onBack={jest.fn()} /> }]);
  render(<RouterProvider router={router} />);
  await screen.findByRole("toolbar");
};
const rowOf = (name: string) => screen.getByRole("radio", { name: new RegExp(name) }) as HTMLInputElement;
const submit = async () => {
  await act(async () => {
    Array.from(document.querySelectorAll<HTMLButtonElement>(".formActionRail button")).find((one) => /제출/.test(one.textContent || ""))!.click();
  });
};

beforeEach(() => {
  [mockSubmit, mockOptions, mockCombos, mockAlert].forEach((mock) => mock.mockReset());
});

test("선착순: 남은 자리와 마감이 보이고, 마감된 것은 고를 수 없다", async () => {
  mockForm = formOf([{ _id: "club", label: "동아리", type: "radio", options: ["천문", "도예"], duplicateCheck: dup("free", 20) }]);
  mockOptions.mockResolvedValue({ ready: true, options: ["천문"], left: { 천문: 3, 도예: 0 } });
  await open();
  expect(await screen.findByText("3자리 남음")).toBeTruthy();
  expect(rowOf("도예").disabled).toBe(true);
  expect(rowOf("천문").disabled).toBe(false);
});

test("내는 사이에 차면 알림창 대신 화면에 알리고 자리를 다시 읽는다", async () => {
  mockForm = formOf([{ _id: "club", label: "동아리", type: "radio", options: ["천문", "도예"], duplicateCheck: dup("free", 1) }]);
  mockOptions.mockResolvedValue({ ready: true, options: ["천문", "도예"], left: { 천문: 1, 도예: 1 } });
  await open();
  await screen.findAllByText("비어 있음");
  fireEvent.click(rowOf("천문"));
  mockSubmit.mockRejectedValue({ response: { status: 409, data: { code: "COMBINATION_TAKEN", message: "이미 마감된 자리입니다." } } });
  mockOptions.mockResolvedValue({ ready: true, options: ["도예"], left: { 천문: 0, 도예: 1 } });
  await submit();
  expect((await screen.findByRole("alert")).textContent).toContain("방금 마감됐어요: 천문");
  expect(mockAlert).not.toHaveBeenCalled();
  expect(await screen.findByText("마감")).toBeTruthy();
  expect(rowOf("천문").checked).toBe(false);
});

test("정한 자리: 날짜 문항도 만들어 둔 날짜만 고르고, 그 날짜의 시각만 보인다", async () => {
  mockForm = formOf([
    { _id: "d", label: "날짜", type: "date", duplicateCheck: dup("preRegistration", 1) },
    { _id: "t", label: "시각", type: "time", duplicateCheck: dup("preRegistration", 1) },
  ]);
  mockCombos.mockResolvedValue({
    combinations: [
      { values: { d: "2027-01-11", t: "15:00" }, total: 1, availableCount: 0 },
      { values: { d: "2027-01-11", t: "15:20" }, total: 1, availableCount: 1 },
      { values: { d: "2027-01-12", t: "16:00" }, total: 1, availableCount: 1 },
    ],
  });
  await open();
  await screen.findByRole("radio", { name: /16:00/ });
  fireEvent.click(document.querySelector('input[value="2027-01-11"]')!);
  expect(rowOf("15:00").disabled).toBe(true);
  expect(rowOf("15:20").disabled).toBe(false);
  expect(screen.queryByRole("radio", { name: /16:00/ })).toBeNull();
});

test("정한 자리인데 만들어 둔 자리가 없으면 빈칸 대신 까닭이 보인다", async () => {
  mockForm = formOf([{ _id: "t", label: "시각", type: "select", options: ["15:00"], duplicateCheck: dup("preRegistration", 1) }]);
  mockCombos.mockResolvedValue({ combinations: [] });
  await open();
  expect(await screen.findByText("아직 열린 자리가 없습니다.")).toBeTruthy();
});

test("정한 자리: 일부만 고르고 내면 남은 칸을 알려 준다", async () => {
  mockForm = formOf([{ _id: "d", label: "날짜", type: "date", duplicateCheck: dup("preRegistration", 1) }]);
  mockCombos.mockResolvedValue({ combinations: [{ values: { d: "2027-01-11" }, total: 1, availableCount: 1 }] });
  await open();
  await screen.findByRole("radio");
  fireEvent.click(screen.getByRole("radio"));
  mockSubmit.mockRejectedValue({ response: { status: 409, data: { code: "COMBINATION_INCOMPLETE", message: "x", params: { fields: "교시" } } } });
  await submit();
  expect((await screen.findByRole("alert")).textContent).toContain("자리를 다 고르지 않았어요: 교시");
  expect(mockAlert).not.toHaveBeenCalled();
  // 「새로 작성」으로 비우면 앞 응답의 안내도 사라진다
  fireEvent.click(screen.getAllByRole("button", { name: /새로 작성/ })[0]);
  fireEvent.click(screen.getAllByRole("button", { name: /한 번 더 누르면|지우기 확인/ })[0]);
  expect(screen.queryByRole("alert")).toBeNull();
});
