/** 역할별 하루 Alt: 표의 셈, 월 한도를 넘을 때 알림, 저장하는 값. */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import i18n from "i18n";
import { notifyAlterRefresh } from "layout/navbar/alterUi/alterRefresh";
import DailyAltLimits from "./DailyAltLimits";
import { draftOf, questionsFor } from "./altLimitModel";

const mockR = jest.fn();
const mockU = jest.fn();
jest.mock("hooks/useDatabase", () => () => ({ R: mockR, U: mockU }));

const ko = i18n.getFixedT("ko");
const person = { user: "u7", userId: "t7", userName: "김예시", dailyAlts: 300 };
const summary = (rest = {}) => ({
  limits: { enabled: true, dailyUserAlts: 200, roles: { manager: 200, teacher: 100, student: 30 }, users: [person] },
  counts: { manager: 2, teacher: 20, student: 100 },
  monthlyLimitAlts: 40000,
  altRate: 1,
  ...rest,
});
const inputOf = (who: string) => screen.findByLabelText(ko("admin:ai.alt.perDayOf", { who })) as Promise<HTMLInputElement>;

beforeEach(() => {
  mockR.mockReset();
  mockU.mockReset().mockResolvedValue({ academy: {} });
  window.alert = jest.fn();
});

test("역할마다 할 수 있는 일과 20일 사용량을 보이고, 월 한도를 넘으면 알린다", async () => {
  mockR.mockResolvedValue(summary());
  render(<DailyAltLimits academyId="a1" memberOptions={[]} />);
  const row = (await inputOf(ko("admin:goals.student"))).closest("tr") as HTMLTableRowElement;
  expect(row.textContent).toContain(ko("admin:ai.alt.questions", { n: 8 }));
  expect(row.textContent).toContain("60,000 Alt");
  expect(screen.getByRole("status").textContent).toBe(ko("admin:ai.alt.overMonth", { total: "108,000", limit: "40,000" }));
  expect(mockR).toHaveBeenCalledWith({ location: "academies/a1/ai/usage-limits" });
});

test("고친 역할과 사람별 값을 함께 저장하고, 0은 저장하지 않는다", async () => {
  mockR.mockResolvedValue(summary({ monthlyLimitAlts: null }));
  render(<DailyAltLimits academyId="a1" memberOptions={[]} />);
  const student = await inputOf(ko("admin:goals.student"));
  expect(screen.queryByRole("status")).toBeNull();
  fireEvent.change(student, { target: { value: "0" } });
  fireEvent.click(screen.getByText(ko("admin:ai.saveLimit")));
  expect(mockU).not.toHaveBeenCalled();
  fireEvent.change(student, { target: { value: "40" } });
  fireEvent.click(screen.getByText(ko("admin:ai.saveLimit")));
  await waitFor(() => expect(mockU).toHaveBeenCalledTimes(1));
  expect(mockU).toHaveBeenCalledWith({
    location: "academies/a1/ai/usage-limits",
    data: { enabled: true, roles: { manager: 200, teacher: 100, student: 40 }, users: [person] },
  });
});

test("한도를 정한 적이 없으면 권하는 값을 채우고, 배수가 큰 모델은 질문 수가 준다", () => {
  const none = summary({ limits: { enabled: false, dailyUserAlts: 0, roles: { manager: 0, teacher: 0, student: 0 }, users: [] } });
  expect(draftOf(none)).toEqual({ manager: "200", teacher: "100", student: "30" });
  expect([questionsFor(200, 1), questionsFor(200, 4)]).toEqual([54, 13]);
});

test("고른 뒤 다른 이름을 쓰면 앞서 고른 사람이 추가되지 않고, 학교를 다시 읽어도 쓰던 값이 남는다", async () => {
  mockR.mockResolvedValue(summary());
  const member = { user: "u8", userId: "s8", userName: "나예시", role: "student" };
  render(<DailyAltLimits academyId="a1" memberOptions={[{ text: "나예시(s8)", value: JSON.stringify(member) }]} />);
  await inputOf(ko("admin:goals.student"));
  const box = screen.getByPlaceholderText(ko("admin:ai.namePh"));
  const add = () => fireEvent.click(screen.getByText(ko("admin:forms.addBtn")));
  const pick = () => {
    fireEvent.focus(box);
    fireEvent.mouseDown(screen.getByText("나예시(s8)"));
  };
  pick();
  fireEvent.focus(box);
  fireEvent.change(box, { target: { value: "다른 사람" } });
  fireEvent.mouseDown(document.body);
  add();
  expect(screen.queryByText("나예시 (s8)")).toBeNull();
  pick();
  add();
  expect(screen.getByText("나예시 (s8)")).toBeInTheDocument();

  notifyAlterRefresh("school");
  await waitFor(() => expect(screen.getByText("나예시 (s8)")).toBeInTheDocument());
  expect(mockR).toHaveBeenCalledTimes(1);
});
