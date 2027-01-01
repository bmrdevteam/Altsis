/** 일정 보기 창: 「수정」「삭제」는 제목 줄에 있고, 반복 일정이면 범위를 먼저 고른다. */
import { fireEvent, render, screen, within } from "@testing-library/react";
import EventPopup from "./Index";

jest.mock("contexts/authContext", () => ({ useAuth: () => ({ currentUser: { _id: "me" }, currentSchool: { _id: "s1" } }) }));
jest.mock("hooks/useAppNavigate", () => ({ useAppNavigate: () => jest.fn() }));

const event: any = { title: "가정 통신", type: "custom", eventId: "e1", userId: "me", sourceType: "manual", scope: "personal", startTimeText: "2027-01-04 10:00", endTimeText: "2027-01-04 11:00" };
const open = (more = {}) => {
  const onEdit = jest.fn();
  const onDelete = jest.fn();
  render(<EventPopup setPopupActive={jest.fn()} event={{ ...event, ...more }} onEdit={onEdit} onDelete={onDelete} />);
  const head = screen.getByText("가정 통신").parentElement as HTMLElement;
  return { onEdit, onDelete, head };
};
afterEach(() => jest.restoreAllMocks());

test("「수정」「삭제」는 제목 옆에 있다", () => {
  jest.spyOn(window, "confirm").mockReturnValue(true);
  const { onEdit, onDelete, head } = open();
  fireEvent.click(within(head).getByRole("button", { name: "수정" }));
  expect(onEdit).toHaveBeenCalledWith(expect.objectContaining({ eventId: "e1" }));
  fireEvent.click(within(head).getByRole("button", { name: "삭제" }));
  expect(onDelete).toHaveBeenCalledWith("e1");
});

test("반복 일정은 범위를 고른 뒤 고친다", () => {
  const { onEdit, head } = open({ isRecurrenceInstance: true, occurrenceStart: "2027-01-04", recurrenceType: "weekly" });
  fireEvent.click(within(head).getByRole("button", { name: "수정" }));
  expect(onEdit).not.toHaveBeenCalled();
  expect(within(head).queryByRole("button", { name: "삭제" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "이 날짜만" }));
  expect(onEdit).toHaveBeenCalledWith(expect.anything(), "this");
});

test("남의 일정에는 단추가 없다", () => {
  const { head } = open({ userId: "other" });
  expect(within(head).queryByRole("button", { name: "수정" })).toBeNull();
});
