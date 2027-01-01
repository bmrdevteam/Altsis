/** 학기나 학교를 바꾸면 일정을 새로 읽고, 늦게 온 앞 학기의 답이 덮지 않는다. */
import { act, render, screen } from "@testing-library/react";
import Calendar from "./Calendar";

let mockAuth: any;
/** 부른 차례대로: 조회 답을 시험이 정한 때에 준다 */
const mockReads: { school?: string; answer: (titles: string[]) => void }[] = [];
const mockSync = jest.fn();

jest.mock("contexts/authContext", () => ({ useAuth: () => mockAuth }));
jest.mock("contexts/themeContext", () => ({ useTheme: () => ({ designStyle: "basic" }) }));
jest.mock("hooks/useRegisterAlterCalendar", () => ({ __esModule: true, default: () => undefined }));
jest.mock("hooks/useAppNavigate", () => ({ useAppNavigate: () => jest.fn() }));
jest.mock("./view/SettingPopup/Index", () => ({ __esModule: true, default: () => null }));
jest.mock("./view/AgendaPanel/Index", () => ({ __esModule: true, default: () => null }));
jest.mock("./view/WeeklyViewer/Index", () => ({
  __esModule: true,
  default: ({ eventMap }: any) => <ul>{Array.from(eventMap.values()).flat().map((one: any) => <li key={one.title}>{one.title}</li>)}</ul>,
}));
jest.mock("hooks/useAPIv2", () => ({
  __esModule: true,
  ALERT_ERROR: jest.fn(),
  default: () => ({
    CalendarEventAPI: {
      RCalendarEvents: ({ query }: any) =>
        new Promise((resolve) =>
          mockReads.push({
            school: query.school,
            answer: (titles) => {
              const now = new Date().toISOString();
              resolve({ calendarEvents: titles.map((title) => ({ _id: title, title, scope: "personal", start: now, end: now, isAllDay: false })) });
            },
          })
        ),
      SyncCalendarEvents: (props: any) => mockSync(props),
    },
    CalendarSettingAPI: { RCalendarSettings: () => new Promise(() => {}) },
  }),
}));

const signedIn = (school: string, season: string) => ({
  currentUser: { _id: "u1" },
  currentSchool: { _id: school },
  currentRegistration: { season },
  currentSeason: undefined,
});
const answer = (index: number, titles: string[]) => act(async () => mockReads[index].answer(titles));

beforeEach(() => {
  localStorage.clear();
  mockReads.length = 0;
  mockSync.mockReset().mockResolvedValue({ synced: 0, updated: 0, removed: 0 });
  mockAuth = signedIn("s1", "t1");
});

test("학기를 바꾸면 일정을 다시 읽고 그 학기의 수업 일정을 맞춘다", async () => {
  const { rerender } = render(<Calendar />);
  await answer(0, ["앞 학기 수업"]);
  expect(screen.getByText("앞 학기 수업")).toBeInTheDocument();
  expect(mockSync).toHaveBeenLastCalledWith({ data: { season: "t1" } });

  mockAuth = signedIn("s1", "t2");
  rerender(<Calendar />);
  await answer(1, ["새 학기 수업"]);
  expect(screen.queryByText("앞 학기 수업")).toBeNull();
  expect(screen.getByText("새 학기 수업")).toBeInTheDocument();
  expect(mockSync).toHaveBeenLastCalledWith({ data: { season: "t2" } });
  expect(mockSync).toHaveBeenCalledTimes(2);
});

test("늦게 온 앞 학교의 답은 버린다", async () => {
  const { rerender } = render(<Calendar />);
  mockAuth = signedIn("s2", "t9");
  rerender(<Calendar />);
  expect(mockReads.map((read) => read.school)).toEqual(["s1", "s2"]);
  await answer(1, ["지금 학교"]);
  await answer(0, ["앞 학교"]);
  expect(screen.getByText("지금 학교")).toBeInTheDocument();
  expect(screen.queryByText("앞 학교")).toBeNull();
});

test("앞 학기의 맞추기가 늦게 끝나도 지금 학기를 다시 읽지 않는다", async () => {
  let finish: (value: unknown) => void = () => {};
  mockSync.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
  const { rerender } = render(<Calendar />);
  await answer(0, []);
  mockAuth = signedIn("s1", "t2");
  rerender(<Calendar />);
  await answer(1, ["새 학기 수업"]);
  await act(async () => finish({ synced: 3, updated: 0, removed: 0 }));
  expect(mockReads).toHaveLength(2);
});
