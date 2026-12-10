import { notifyAlterRefresh, onAlterRefresh } from "./alterRefresh";

describe("Alter 설정 변경 알림", () => {
  test("같은 범위를 듣는 화면만 다시 읽고, 해제하면 더 듣지 않는다", () => {
    const calendar = jest.fn();
    const boards = jest.fn();
    const stopCalendar = onAlterRefresh("calendarSettings", calendar);
    const stopBoards = onAlterRefresh("boards", boards);
    notifyAlterRefresh("calendarSettings");
    expect(calendar).toHaveBeenCalledTimes(1);
    expect(boards).not.toHaveBeenCalled();
    stopCalendar();
    notifyAlterRefresh("calendarSettings");
    expect(calendar).toHaveBeenCalledTimes(1);
    stopBoards();
  });
});
