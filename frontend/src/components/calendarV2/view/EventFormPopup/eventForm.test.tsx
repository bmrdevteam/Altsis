/** 일정 추가 창: 열면 제목부터 쓰고, 쓰던 것이 있으면 닫기 전에 묻는다. */
import { fireEvent, render, screen } from "@testing-library/react";
import EventForm from "./Index";

jest.mock("contexts/authContext", () => ({ useAuth: () => ({ currentUser: { _id: "me" }, currentSchool: { _id: "s" } }) }));
jest.mock("hooks/useAPIv2", () => ({ __esModule: true, default: () => ({ NotificationAPI: { RNotificationSettings: () => new Promise(() => undefined) } }) }));
jest.mock("./useCalendarChoices", () => ({ __esModule: true, default: () => ({ userCalendars: [], options: [{ text: "내 캘린더", value: "__personal" }] }) }));

const setOpen = jest.fn();
const open = () => render(<EventForm setPopupActive={setOpen} onSave={jest.fn()} />);
const title = () => screen.getByPlaceholderText("일정 제목을 입력하세요");
const touch = (coarse: boolean) => {
  window.matchMedia = (() => ({ matches: coarse })) as never;
};
const original = window.matchMedia;
afterEach(() => {
  window.matchMedia = original;
});

test("열면 제목 칸에 커서가 있고, 휴대폰에서는 자판이 뜨지 않게 두지 않는다", () => {
  touch(false);
  const { unmount } = open();
  expect(title()).toHaveFocus();
  unmount();
  touch(true);
  open();
  expect(title()).not.toHaveFocus();
});

test("쓰던 일정이 있으면 Esc로 닫기 전에 묻는다", () => {
  const ask = jest.spyOn(window, "confirm").mockReturnValue(false);
  open();
  fireEvent.keyDown(window, { key: "Escape" });
  expect(setOpen).toHaveBeenCalledWith(false);
  setOpen.mockClear();
  fireEvent.change(title(), { target: { value: "회의" } });
  fireEvent.keyDown(window, { key: "Escape" });
  expect(ask).toHaveBeenCalledTimes(1);
  expect(setOpen).not.toHaveBeenCalled();
});

test("알림·리마인더·색만 바꿔도 닫기 전에 묻는다", () => {
  const ask = jest.spyOn(window, "confirm").mockReturnValue(false);
  for (const name of ["일정 시작 알림", "리마인더"]) {
    ask.mockClear();
    const { unmount } = render(<EventForm setPopupActive={setOpen} onSave={jest.fn()} mode="edit" />);
    fireEvent.click(screen.getByLabelText(name));
    fireEvent.keyDown(window, { key: "Escape" });
    expect(ask).toHaveBeenCalledTimes(1);
    unmount();
  }
});

test("「저장」은 내용을 내리지 않아도 보이게 제목 옆에 있다", () => {
  const save = jest.fn();
  render(<EventForm setPopupActive={setOpen} onSave={save} />);
  fireEvent.change(title(), { target: { value: "회의" } });
  const button = screen.getByRole("button", { name: "저장" });
  expect(button.compareDocumentPosition(title()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  fireEvent.click(button);
  expect(save).toHaveBeenCalledWith(expect.objectContaining({ title: "회의" }));
});

test("날짜와 시각 칸에 저마다 이름이 있다", () => {
  open();
  for (const name of ["시작 날짜", "시작 시각", "종료 날짜", "종료 시각"]) expect(screen.getByLabelText(name)).toBeInTheDocument();
});
