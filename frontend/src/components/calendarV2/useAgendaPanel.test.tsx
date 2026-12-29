import { fireEvent, render, screen } from "@testing-library/react";
import useAgendaPanel from "./useAgendaPanel";

jest.mock("hooks/useUnreadNotificationCount", () => (enabled: boolean) => (enabled ? 3 : 0));

const Panel = () => {
  const { layoutRef, isOpen, isNarrow, unreadCount, toggle, showCalendar } = useAgendaPanel(true);
  return (
    <div ref={layoutRef}>
      <p>{`${isNarrow ? "좁음" : "넓음"} ${isOpen ? "열림" : "닫힘"} ${unreadCount}`}</p>
      <button onClick={toggle}>패널</button>
      <button onClick={showCalendar}>오늘</button>
    </div>
  );
};
const open = (width: number) => {
  jest.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ width } as DOMRect);
  return render(<Panel />);
};
const press = (name: string) => fireEvent.click(screen.getByText(name));

beforeEach(() => localStorage.clear());
afterEach(() => jest.restoreAllMocks());

test("넓으면 처음부터 열려 있고, 닫은 것을 기억한다", () => {
  const { unmount } = open(1200);
  expect(screen.getByText("넓음 열림 0")).toBeInTheDocument();
  press("패널");
  expect(screen.getByText("넓음 닫힘 3")).toBeInTheDocument();
  unmount();
  open(1200);
  expect(screen.getByText("넓음 닫힘 3")).toBeInTheDocument();
});

test("좁으면 달력으로 시작해 「패널」로 바꿔 보고, 넓은 화면의 기억은 건드리지 않는다", () => {
  open(390);
  expect(screen.getByText("좁음 닫힘 3")).toBeInTheDocument();
  press("패널");
  expect(screen.getByText("좁음 열림 0")).toBeInTheDocument();
  press("오늘");
  expect(screen.getByText("좁음 닫힘 3")).toBeInTheDocument();
  expect(localStorage).toHaveLength(0);
});
