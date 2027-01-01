import "i18n";
import { act, fireEvent, render, screen } from "@testing-library/react";
import NewChat from "./NewChat";

const mockSearch = jest.fn();
const mockCreate = jest.fn();
const onChatCreated = jest.fn();
jest.mock("hooks/useAPIv2", () => ({
  __esModule: true,
  default: () => ({ ChatAPI: { RChatUsers: (props: unknown) => mockSearch(props), CChatRoom: (props: unknown) => mockCreate(props) } }),
  ALERT_ERROR: jest.fn(),
}));
jest.mock("contexts/authContext", () => ({
  useAuth: () => ({ currentUser: { _id: "me" }, currentSchool: { school: "s1" }, currentRegistration: { season: "t1" } }),
}));
jest.mock("components/popup/Popup", () => ({ __esModule: true, default: ({ children, headActions }: any) => <div><header>{headActions}</header>{children}</div> }));

const person = (name: string) => ({ _id: name, userId: name, userName: name });
/** 답을 시험이 정한 때에 준다 */
const answers: ((users: unknown[]) => void)[] = [];
const type = (text: string) => fireEvent.change(screen.getByRole("textbox"), { target: { value: text } });
const wait = () => act(async () => void jest.advanceTimersByTime(300));
const answer = (index: number, users: unknown[]) => act(async () => answers[index](users));

beforeEach(() => {
  jest.useFakeTimers();
  answers.length = 0;
  mockSearch.mockReset().mockImplementation(() => new Promise((resolve) => answers.push((users) => resolve({ users }))));
  render(<NewChat onClose={jest.fn()} onChatCreated={onChatCreated} />);
});
afterEach(() => jest.useRealTimers());

it("답이 오기 전에는 사람이 없다고 하지 않는다", async () => {
  expect(screen.queryByText("사용자가 없습니다")).toBeNull();
  await wait();
  await answer(0, []);
  expect(screen.getByText("사용자가 없습니다")).toBeInTheDocument();
  type("김");
  expect(screen.queryByText("검색 결과가 없습니다")).toBeNull();
  await wait();
  expect(screen.queryByText("검색 결과가 없습니다")).toBeNull();
  await answer(1, []);
  expect(screen.getByText("검색 결과가 없습니다")).toBeInTheDocument();
});

it("늦게 온 앞 글자의 답이 지금 답을 덮지 않는다", async () => {
  type("김");
  await wait();
  type("김하");
  await wait();
  await answer(1, [person("김하늘")]);
  await answer(0, [person("김바다")]);
  expect(screen.getAllByText("김하늘").length).toBeGreaterThan(0);
  expect(screen.queryByText("김바다")).toBeNull();
});

it("1:1 상대로 찾는다", async () => {
  await wait();
  expect(mockSearch).toHaveBeenCalledWith({ query: { q: undefined, sid: "s1", seasonId: "t1", direct: true } });
});

it("사람은 단추로 고르고, 고른 사람과 시작한다", async () => {
  mockCreate.mockResolvedValue({ room: { _id: "r1" } });
  await wait();
  await answer(0, [person("김하늘"), person("김바다")]);
  const start = screen.getByRole("button", { name: "채팅 시작" });
  expect(start).toBeDisabled();
  const [sky, sea] = ["김하늘", "김바다"].map((name) => screen.getByRole("button", { name: new RegExp(name) }));
  fireEvent.click(sky);
  fireEvent.click(sea);
  expect(sky).toHaveAttribute("aria-pressed", "false");
  expect(sea).toHaveAttribute("aria-pressed", "true");
  await act(async () => void fireEvent.click(start));
  expect(mockCreate.mock.calls[0][0].data.participants).toEqual([expect.objectContaining({ user: "김바다" })]);
  expect(onChatCreated).toHaveBeenCalledWith({ _id: "r1" });
});
