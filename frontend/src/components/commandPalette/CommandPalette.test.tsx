/** 상단 검색: 설정·내 정보도 찾고, 글자를 고치는 동안 앞 검색어의 결과를 보이지 않는다. */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { setStorageAccount } from "utils/accountStorage";
import CommandPalette from "./CommandPalette";
import { saveRecentSearch } from "./recentSearches";

const mockNavigate = jest.fn();
const mockSearchPosts = jest.fn();
const mockBoards = jest.fn();
const mockAuth: any = {
  currentUser: { _id: "me", userId: "s1", academyId: "a", auth: "member" },
  currentSchool: { _id: "school", goalsEnabled: true },
  currentRegistration: { role: "student", season: "season", school: "school" },
  currentSeason: { registrations: [] },
};
jest.mock("contexts/authContext", () => ({ useAuth: () => mockAuth }));
jest.mock("hooks/useAppNavigate", () => ({ useAppNavigate: () => mockNavigate }));
jest.mock("hooks/useAPIv2", () => ({
  __esModule: true,
  default: () => ({
    SyllabusAPI: {
      RSyllabuses: async () => ({ syllabuses: [{ _id: "c1", classTitle: "English 회화", userName: "김선생", time: [] }] }),
    },
    PostAPI: { SearchPosts: mockSearchPosts },
    BoardAPI: { RBoards: mockBoards },
  }),
}));

const type = (value: string) => fireEvent.change(screen.getByPlaceholderText("검색..."), { target: { value } });
const settle = () =>
  act(async () => {
    jest.advanceTimersByTime(400);
  });

beforeEach(() => {
  jest.useFakeTimers();
  mockNavigate.mockReset();
  mockSearchPosts.mockReset().mockResolvedValue({ posts: [] });
  mockBoards.mockReset().mockResolvedValue({ boards: [{ _id: "b1", name: "교무 행정" }, { _id: "b2", name: "과학반" }] });
  mockAuth.currentRegistration = { ...mockAuth.currentRegistration, role: "student" };
  render(<CommandPalette onClose={jest.fn()} />);
});
afterEach(() => jest.useRealTimers());

test("설정과 그 안의 칸, 내 정보를 찾아 연다. 학생에게 없는 Alter 칸은 나오지 않는다", () => {
  expect(screen.getByText("내 정보")).toBeTruthy();
  expect(screen.queryByText("설정 > 테마")).toBeNull();
  type("설정");
  expect(screen.getByText("설정 > 알림")).toBeTruthy();
  expect(screen.queryByText("설정 > Alter")).toBeNull();
  fireEvent.click(screen.getByText("설정 > 테마"));
  expect(mockNavigate).toHaveBeenCalledWith("/settings?tab=theme");
});

test("영어 이름은 대소문자를 가리지 않고 찾고, 검색어를 고치면 앞 결과가 바로 사라진다", async () => {
  type("english");
  expect(screen.queryByText("검색 결과가 없습니다")).toBeNull();
  await settle();
  expect(screen.getByText("English 회화")).toBeTruthy();
  type("없는 말");
  expect(screen.queryByText("English 회화")).toBeNull();
  expect(screen.getByText("검색 중...")).toBeTruthy();
  await settle();
  expect(screen.getByText("검색 결과가 없습니다")).toBeTruthy();
});

test("늦게 온 앞 검색어의 게시물은 버린다", async () => {
  let answerFirst: (value: unknown) => void = () => {};
  mockSearchPosts.mockReturnValueOnce(new Promise((resolve) => (answerFirst = resolve)));
  type("첫째");
  await settle();
  type("둘째");
  await settle();
  await act(async () => answerFirst({ posts: [{ _id: "p1", title: "첫째 글", board: "b" }] }));
  expect(screen.queryByText("첫째 글")).toBeNull();
  expect(screen.getByText("검색 결과가 없습니다")).toBeTruthy();
});

test("내가 볼 수 있는 보드를 이름으로 찾아 연다. 목록은 한 번만 읽는다", async () => {
  type("교무");
  await settle();
  expect(mockBoards).toHaveBeenCalledWith({ query: { school: "school", season: "season" } });
  expect(screen.queryByText("과학반")).toBeNull();
  type("교무 행");
  await settle();
  expect(mockBoards).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByText("교무 행정"));
  expect(mockNavigate).toHaveBeenCalledWith("/boards/b1");
});

describe("최근 검색", () => {
  const user = { _id: "r1", user: "u9", userId: "s9", userName: "김별", role: "student", grade: "2" };
  const save = (id: string, label: string, path?: string, school = "school") =>
    saveRecentSearch({ id, category: id.split("-")[0] as "user", label, icon: "search", path, action: () => {} }, school);
  const reopen = () => {
    cleanup();
    render(<CommandPalette onClose={jest.fn()} />);
  };
  beforeEach(() => {
    localStorage.clear();
    setStorageAccount("me");
  });
  afterEach(() => {
    mockAuth.currentSeason = { registrations: [] };
    setStorageAccount(null);
  });

  test("고르면 검색어를 채우지 않고 바로 연다", () => {
    mockAuth.currentSeason = { registrations: [user] };
    save("user-u9", "김별");
    reopen();
    fireEvent.click(screen.getByText("김별"));
    expect(mockNavigate).toHaveBeenLastCalledWith("/search/u9");
    save("post-p1", "안내문", "/boards/b1/post/p1");
    reopen();
    fireEvent.keyDown(screen.getByPlaceholderText("검색..."), { key: "Enter" });
    expect(mockNavigate).toHaveBeenLastCalledWith("/boards/b1/post/p1");
  });

  test("이번 학기에서 볼 수 없는 사람과 다른 학교의 글은 나오지 않는다", () => {
    save("user-u9", "김별");
    save("post-p1", "안내문", "/boards/b1/post/p1", "other");
    reopen();
    expect(screen.queryByText("김별")).toBeNull();
    expect(screen.queryByText("안내문")).toBeNull();
    expect(screen.queryByText("최근 검색")).toBeNull();
  });
});
