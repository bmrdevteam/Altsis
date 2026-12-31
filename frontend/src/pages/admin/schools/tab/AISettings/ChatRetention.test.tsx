/** 학교 AI 설정의 「대화 보관」 */
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ChatRetention from "./ChatRetention";

jest.mock("pages/owner/academies/tab/Plans/Index", () => ({ PlanHint: () => null }));

const onSave = jest.fn();
let confirm: jest.SpyInstance;
beforeEach(() => {
  onSave.mockReset();
  confirm = jest.spyOn(window, "confirm").mockReturnValue(true);
});
afterEach(() => jest.restoreAllMocks());
const group = (name: string) => within(screen.getByRole("group", { name }));
const since = "2026-01-01T00:00:00.000Z";

test("정하지 않은 학교는 「계속」이고, 기간을 줄일 때만 묻는다", async () => {
  const { rerender } = render(<ChatRetention retention={undefined} onSave={onSave} />);
  expect(group("Alter 대화").getByRole("button", { name: "계속" })).toHaveAttribute("aria-pressed", "true");
  confirm.mockReturnValueOnce(false);
  await userEvent.click(group("Alter 대화").getByRole("button", { name: "1년" }));
  expect(onSave).not.toHaveBeenCalled();
  await userEvent.click(group("활동 챗봇 대화").getByRole("button", { name: "3년" }));
  expect(onSave).toHaveBeenLastCalledWith("formChat", 36);
  expect(confirm).toHaveBeenCalledTimes(2);
  rerender(<ChatRetention retention={{ alter: { months: 6, since } }} onSave={onSave} />);
  await userEvent.click(group("Alter 대화").getByRole("button", { name: "계속" }));
  expect(onSave).toHaveBeenLastCalledWith("alter", 0);
  expect(confirm).toHaveBeenCalledTimes(2);
});

test("곧 지워질 수를 보이고, 지우지 않는 서버에서는 그렇게 알린다", () => {
  const retention = { alter: { months: 6, since } };
  const { rerender } = render(<ChatRetention retention={retention} info={{ deletes: true, soon: { alter: 2, formChat: 0 } }} onSave={onSave} />);
  expect(screen.getByText("30일 안에 2개가 지워집니다")).toBeInTheDocument();
  rerender(<ChatRetention retention={retention} info={{ deletes: false, soon: { alter: 2, formChat: 0 } }} onSave={onSave} />);
  expect(screen.getByText("이 서버에서는 지우지 않습니다")).toBeInTheDocument();
});
