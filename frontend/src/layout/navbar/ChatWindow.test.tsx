import "i18n";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { TChatMessage, TChatRoom } from "types/chat";
import ChatWindow from "./ChatWindow";
import { setStorageAccount } from "utils/accountStorage";
import { directRoomStub } from "./chatWindow/directRoom";

const me = { _id: "me", userId: "mina", userName: "미나" };
const joon = { user: "joon", userId: "joon", userName: "준" };
let mockDesign = "modern";
const mockAPI = {
  RChatMessages: jest.fn(),
  UChatRoomRead: jest.fn(),
  CChatRoom: jest.fn(),
  CChatMessage: jest.fn(),
};

jest.mock("hooks/useAPIv2", () => ({
  __esModule: true,
  default: () => ({ ChatAPI: mockAPI }),
  ALERT_ERROR: jest.fn(),
}));
jest.mock("hooks/useChatThreadAPI", () => ({ __esModule: true, default: () => ({}) }));
jest.mock("hooks/useAppNavigate", () => ({ useAppNavigate: () => jest.fn() }));
jest.mock("contexts/authContext", () => ({ useAuth: () => ({ currentUser: { _id: "me", userId: "mina", userName: "미나" } }) }));
jest.mock("contexts/themeContext", () => ({ useTheme: () => ({ designStyle: mockDesign }) }));
jest.mock("components/drive/attach/DriveAttach", () => ({ __esModule: true, default: () => null }));
jest.mock("./chatWindow/BoardChatInline", () => ({ __esModule: true, default: () => null }));
jest.mock("./NewChat", () => ({ __esModule: true, default: () => null }));

const room = (extra: Partial<TChatRoom> = {}) =>
  ({
    _id: "r1",
    type: "direct",
    participants: [{ user: me._id, userId: me.userId, userName: me.userName }, joon],
    ...extra,
  } as unknown as TChatRoom);
const message = (id: string, sender: typeof me, content: string, minute: number) =>
  ({
    _id: id,
    room: "r1",
    sender: sender._id,
    senderId: sender.userId,
    senderName: sender.userName,
    messageType: "text",
    content,
    createdAt: `2026-12-30T01:${String(minute).padStart(2, "0")}:00.000Z`,
  } as unknown as TChatMessage);
const them = { _id: "joon", userId: "joon", userName: "준" };

const onClose = jest.fn();
const show = (opened: TChatRoom, onRoomSelect = jest.fn(), isWideRef = { current: false }) => {
  const props = {
    rooms: opened._id ? [opened] : [],
    onBoardRoomSelect: jest.fn(),
    onClose,
    onRoomSelect,
    onNewChatCreated: jest.fn(),
    onRoomLeft: jest.fn(),
    isWideRef,
  };
  return render(<ChatWindow room={opened} {...props} />);
};

beforeEach(() => {
  Object.values(mockAPI).forEach((fn) => fn.mockReset());
  mockAPI.UChatRoomRead.mockResolvedValue({});
  window.HTMLElement.prototype.scrollIntoView = jest.fn();
});

test("a 1:1 room is drawn with the same message rows and input as board chat", async () => {
  mockAPI.RChatMessages.mockResolvedValue({
    messages: [message("a", them, "내일 봬요", 1), message("b", me, "네 선생님", 5)],
  });
  const { container } = show(room());

  const theirs = (await screen.findByText("내일 봬요")).closest(".message_group") as HTMLElement;
  expect(theirs).not.toHaveClass("mine");
  expect(theirs.querySelector(".sender_line")).toHaveTextContent("준");
  expect(screen.getByText("네 선생님").closest(".message_group")).toHaveClass("mine");
  expect(container.ownerDocument.querySelector(".input_area textarea")).toBeInTheDocument();
  // 스레드는 보드 채팅에만 있다
  expect(screen.queryByLabelText("스레드로 답글")).toBeNull();
});

test("messages that came after I last read start under the unread line", async () => {
  mockAPI.RChatMessages.mockResolvedValue({
    messages: [message("a", them, "읽은 글", 1), message("b", them, "새 글", 5)],
  });
  const opened = room();
  opened.participants[0].lastReadAt = "2026-12-30T01:03:00.000Z";
  show(opened);

  await screen.findByText("새 글");
  expect(document.querySelector("#board-chat-msg-b .unread_divider")).toBeInTheDocument();
  expect(document.querySelector("#board-chat-msg-a .unread_divider")).toBeNull();
});

test("the room is made only when the first message is sent", async () => {
  const made = room({ _id: "new" });
  mockAPI.CChatRoom.mockResolvedValue({ room: made });
  mockAPI.CChatMessage.mockResolvedValue({ message: message("c", me, "안녕하세요", 9) });
  const onRoomSelect = jest.fn();
  const mine = { user: me._id, userId: me.userId, userName: me.userName };
  show(directRoomStub(mine, joon), onRoomSelect);

  expect(mockAPI.CChatRoom).not.toHaveBeenCalled();
  const input = document.querySelector("textarea") as HTMLTextAreaElement;
  fireEvent.change(input, { target: { value: "안녕하세요" } });
  fireEvent.keyDown(input, { key: "Enter" });

  await waitFor(() => expect(onRoomSelect).toHaveBeenCalledWith(made));
  expect(mockAPI.CChatRoom).toHaveBeenCalledTimes(1);
  expect(mockAPI.CChatMessage).toHaveBeenCalledWith({ params: { roomId: "new" }, data: { content: "안녕하세요" } });
});

test("scrolling to the top brings older messages and stops at the end", async () => {
  const page = Array.from({ length: 50 }, (_, i) => message(`m${i}`, them, `글 ${i}`, i));
  mockAPI.RChatMessages.mockResolvedValueOnce({ messages: page });
  show(room());
  await screen.findByText("글 0");

  const older = { ...message("old", them, "더 옛 글", 0), createdAt: "2026-12-29T01:00:00.000Z" };
  mockAPI.RChatMessages.mockResolvedValueOnce({ messages: [older] });
  const area = document.querySelector(".messages_area") as HTMLElement;
  fireEvent.scroll(area);
  await screen.findByText("더 옛 글");
  expect(mockAPI.RChatMessages).toHaveBeenLastCalledWith({
    params: { roomId: "r1" },
    query: { limit: 50, before: page[0].createdAt },
  });

  fireEvent.scroll(area);
  expect(mockAPI.RChatMessages).toHaveBeenCalledTimes(2);
});

test.each(["modern", "classic"])("「크게」 연 창은 디자인(%s)과 상관없이 Alter와 나란히 둘 수 있다", async (design) => {
  mockDesign = design;
  mockAPI.RChatMessages.mockResolvedValue({ messages: [] });
  const isWideRef = { current: false };
  show(room(), undefined, isWideRef);
  fireEvent.click(await screen.findByRole("button", { name: "크게 보기" }));
  expect(isWideRef.current).toBe(true);
  mockDesign = "modern";
});

test("the unread count sits on the last of my messages in a row, and where it changes", async () => {
  mockAPI.RChatMessages.mockResolvedValue({
    messages: [message("a", me, "첫 글", 1), message("b", me, "둘째 글", 2), message("c", me, "셋째 글", 3), message("d", me, "넷째 글", 4)],
  });
  const opened = room();
  opened.participants[1].lastReadAt = "2026-12-30T01:02:30.000Z";
  show(opened);
  await screen.findByText("넷째 글");
  const unreadOn = (id: string) => document.querySelector(`#board-chat-msg-${id} .unreadCount`)?.textContent;
  expect(["a", "b", "c", "d"].map(unreadOn)).toEqual([undefined, undefined, undefined, "1"]);
});

test("where the unread count changes inside a row, both counts are shown", async () => {
  const members = ["x", "y"].map((id) => ({ user: id, userId: id, userName: id, joinedAt: "" }));
  const opened = room({ participants: [{ user: me._id, userId: me.userId, userName: me.userName, joinedAt: "" }, ...members] as any });
  opened.participants[1].lastReadAt = "2026-12-30T01:01:30.000Z";
  mockAPI.RChatMessages.mockResolvedValue({ messages: [message("a", me, "첫 글", 1), message("b", me, "둘째 글", 2)] });
  show(opened);
  await screen.findByText("둘째 글");
  const unreadOn = (id: string) => document.querySelector(`#board-chat-msg-${id} .unreadCount`)?.textContent;
  expect(["a", "b"].map(unreadOn)).toEqual(["1", "2"]);
});

test("Esc는 안에서 열린 것부터 하나씩 닫고, 창을 닫아도 쓰던 글은 남는다", async () => {
  setStorageAccount("me");
  onClose.mockClear();
  mockAPI.RChatMessages.mockResolvedValue({ messages: [message("a", them, "안녕", 1)] });
  const { unmount } = show(room());
  const escape = () => fireEvent.keyDown(document.body, { key: "Escape" });
  await screen.findByText("안녕");
  fireEvent.click(screen.getByRole("button", { name: "전체 화면으로 보기" }));
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "쓰던 글" } });
  fireEvent.click(screen.getByRole("button", { name: "메시지 메뉴" }));
  escape();
  expect(screen.getByRole("button", { name: "메시지 메뉴" })).toHaveAttribute("aria-expanded", "false");
  expect(screen.getByRole("button", { name: "전체 화면 끝내기" })).toBeTruthy();
  escape();
  expect(screen.getByRole("button", { name: "전체 화면으로 보기" })).toBeTruthy();
  expect(onClose).not.toHaveBeenCalled();
  escape();
  expect(onClose).toHaveBeenCalledTimes(1);
  unmount();
  show(room());
  expect(await screen.findByDisplayValue("쓰던 글")).toBeTruthy();
});
