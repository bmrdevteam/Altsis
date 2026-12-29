import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import NoticeSuggestion from "components/noticeSuggestion/NoticeSuggestion";
import { notifyAlterRefresh } from "layout/navbar/alterUi/alterRefresh";
import type { TNotificationReceived } from "types/notification";
import useNoticeSuggestions from "./useNoticeSuggestions";

const mockAsk = jest.fn();
const mockOpen = jest.fn();
let mockRole = "teacher";
jest.mock("contexts/alterContext", () => ({ useAlter: () => ({ askAlter: mockAsk, openAlterConversation: mockOpen }) }));
jest.mock("contexts/authContext", () => ({
  useAuth: () => ({ currentSchool: { _id: "s1" }, currentSeason: { _id: "season1" }, currentRegistration: { role: mockRole, season: "season1" }, currentUser: { _id: "u1", auth: "member" } }),
}));
jest.mock("hooks/useAlterEnabled", () => ({ __esModule: true, default: () => true }));
jest.mock("hooks/useAPIv2", () => ({ ALERT_ERROR: jest.fn() }));

const notice = (id: string, extra: Partial<TNotificationReceived>) =>
  ({ _id: id, type: "received", title: "알림", checked: false, ...extra }) as TNotificationReceived;
const deadline = notice("n1", { notificationType: "formDeadline", relatedEntity: { type: "altForm", id: "f1" }, i18n: { title: { key: "form.deadline.titleTomorrow", params: { formTitle: "광합성 퀴즈" } } } });
const post = notice("n2", { notificationType: "newPost", relatedEntity: { type: "post", id: "p1" }, i18n: { title: { key: "post.new.title", params: { title: "체험학습 안내" } } } });
const invite = notice("n3", { notificationType: "classInvitation", relatedEntity: { type: "syllabus", id: "y1" } });

let answers: Record<string, unknown> = {};
const calls: { url: string; body?: unknown }[] = [];
let startStatus = 200;
beforeEach(() => {
  mockRole = "teacher";
  startStatus = 200;
  answers = { n1: { kind: "remind", count: 4 }, n2: { kind: "addEvent", entity: { type: "post", id: "p1" } } };
  calls.length = 0;
  mockAsk.mockReset();
  mockOpen.mockReset();
  global.fetch = jest.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url: String(url), body: init?.body ? JSON.parse(String(init.body)) : undefined });
    if (init?.method === "POST") return { ok: startStatus === 200, status: startStatus, json: async () => ({ conversationId: "c1" }) };
    return { ok: true, status: 200, json: async () => ({ suggestions: answers }) };
  }) as unknown as typeof fetch;
});

const List = ({ items }: { items: TNotificationReceived[] }) => {
  const { suggestions, start, busyId } = useNoticeSuggestions(items);
  return (
    <>
      {items.map((one) => (
        <NoticeSuggestion key={one._id} suggestion={suggestions[one._id]} busy={busyId === one._id} onStart={() => void start(one, suggestions[one._id])} />
      ))}
    </>
  );
};

test("미제출 알림은 카드가 든 대화를 열고, 대화에는 무엇을 눌렀는지 남긴다", async () => {
  render(<List items={[deadline, post, invite]} />);
  fireEvent.click(await screen.findByRole("button", { name: "미제출 4명에게 알림" }));
  await waitFor(() => expect(mockOpen).toHaveBeenCalledWith("c1"));
  expect(calls[1]).toMatchObject({ body: { season: "season1", label: "미제출 4명에게 알림 · 광합성 퀴즈" } });
  expect(calls[1].url).toMatch(/notice-suggestions\/n1$/);
  expect(mockAsk).not.toHaveBeenCalled();
});

test("새 글의 일정은 무엇을 눌렀는지와 함께 Alter에 바로 부탁한다", async () => {
  render(<List items={[post]} />);
  fireEvent.click(await screen.findByRole("button", { name: "일정에 넣기" }));
  expect(mockAsk).toHaveBeenCalledWith({ text: "「체험학습 안내」 글에 나온 일정을 내 캘린더에 넣어 줘", notice: { type: "post", id: "p1" } });
  expect(calls).toHaveLength(1);
});

test("보낸 뒤에는 단추 대신 한 일이 보인다", async () => {
  render(<List items={[deadline]} />);
  await screen.findByRole("button", { name: "미제출 4명에게 알림" });
  answers = { n1: { kind: "remind", done: true, count: 3 } };
  await act(async () => notifyAlterRefresh("boards"));
  expect(await screen.findByText("3명에게 보냈어요")).toBeInTheDocument();
  expect(screen.queryByRole("button")).toBeNull();
});

test("그사이 처리됐으면 대화를 열지 않고 제안을 다시 읽는다", async () => {
  startStatus = 409;
  render(<List items={[deadline]} />);
  const button = await screen.findByRole("button", { name: "미제출 4명에게 알림" });
  answers = {};
  fireEvent.click(button);
  await waitFor(() => expect(screen.queryByRole("button")).toBeNull());
  expect(mockOpen).not.toHaveBeenCalled();
});

test("학생이거나 제안할 알림이 없으면 서버에 묻지 않는다", async () => {
  render(<List items={[invite]} />);
  mockRole = "student";
  render(<List items={[deadline]} />);
  await act(async () => {});
  expect(calls).toHaveLength(0);
});
