/** 「공유」 창: 작성자는 범위를 바꾸고, 볼 수 있는 사람은 링크를 복사하거나 채팅으로 보낸다. */
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import ShareDialog from "./ShareDialog";

const mockUTemplate = jest.fn();
const mockCopy = jest.fn();
const mockTalk = jest.fn();
const mockBoardTalk = jest.fn();
const mockAlertError = jest.fn();
let mockChatOn = true;
jest.mock("hooks/useTemplateAPI", () => ({ __esModule: true, default: () => ({ UTemplate: mockUTemplate }) }));
jest.mock("hooks/useAPIv2", () => ({
  __esModule: true,
  default: () => ({
    ChatAPI: { RChatRooms: async () => ({ rooms: [{ _id: "r1", type: "direct", participants: [{ user: "x", userId: "seojun", userName: "윤서준" }, { user: "me", userId: "jiwoo", userName: "한지우" }] }] }), CChatMessage: mockTalk,
    RChatBoardRooms: async () => ({ rooms: [{ _id: "r2", type: "board", board: "b1", boardName: "1반", isGeneral: true, participants: [] }] }) },
    BoardChatAPI: { CBoardChatMessage: mockBoardTalk },
  }),
  ALERT_ERROR: (err: unknown) => mockAlertError(err),
}));
jest.mock("hooks/useAppPrefix", () => ({ useAppPrefix: () => "/ac/s" }));
jest.mock("functions/functions", () => ({ ...jest.requireActual("functions/functions"), copyClipBoard: (text: string) => mockCopy(text) }));
jest.mock("contexts/authContext", () => ({ useAuth: () => ({ currentUser: { _id: "me", userId: "jiwoo" }, currentSchool: { _id: "s1", chatEnabled: mockChatOn }, currentSeason: { _id: "t1" } }) }));

const URL_ = "http://localhost/ac/s/boards?template=t1";
const template = (extra: object = {}) => ({ _id: "t1", kind: "boardPost", title: "주간 회의록", version: 1, academyId: "ac", scope: "school", can: { edit: true, remove: true }, ...extra }) as any;
const open = (one = template()) => {
  const onSaved = jest.fn();
  render(<ShareDialog template={one} onSaved={onSaved} onClose={jest.fn()} />);
  return onSaved;
};
const button = (name: string) => screen.getByRole("button", { name });

beforeEach(() => {
  jest.clearAllMocks();
  mockChatOn = true;
  mockCopy.mockResolvedValue("ok");
  mockTalk.mockResolvedValue({});
  mockBoardTalk.mockResolvedValue({});
});

test("범위를 바꿔 저장한다. 바꾸지 않았으면 저장할 수 없다", async () => {
  mockUTemplate.mockResolvedValue({ template: template({ scope: "global" }) });
  const onSaved = open();
  expect(button("저장")).toBeDisabled();
  fireEvent.click(screen.getByRole("radio", { name: "전체" }));
  fireEvent.click(button("저장"));
  await waitFor(() => expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ scope: "global" })));
  expect(mockUTemplate.mock.calls[0][0]).toMatchObject({ params: { _id: "t1" }, data: { scope: "global" } });
});

test("링크는 그 템플릿을 여는 주소다. 복사하지 못하면 알린다", async () => {
  open();
  fireEvent.click(button("링크 복사"));
  expect(await screen.findByRole("button", { name: "복사했습니다" })).toBeInTheDocument();
  expect(mockCopy).toHaveBeenCalledWith(URL_);
});

test("복사하지 못하면 알린다", async () => {
  mockCopy.mockResolvedValue(new Error("denied"));
  open();
  fireEvent.click(button("링크 복사"));
  await waitFor(() => expect(mockAlertError).toHaveBeenCalled());
  expect(button("링크 복사")).toBeInTheDocument();
});

test("고칠 수 없는 사람에게는 범위가 없고 링크와 채팅만 있다", () => {
  open(template({ can: { edit: false, remove: false } }));
  expect(screen.queryByRole("radio")).toBeNull();
  expect(screen.queryByRole("button", { name: "저장" })).toBeNull();
  expect(button("링크 복사")).toBeEnabled();
});

test("「나만」이면 받은 사람이 열 수 없으므로 링크와 채팅을 막는다", () => {
  open(template({ scope: "private" }));
  expect(button("링크 복사")).toBeDisabled();
  expect(button("채팅으로 보내기")).toBeDisabled();
});

test("채팅을 쓰지 않는 학교에는 채팅 단추가 없다", () => {
  mockChatOn = false;
  open();
  expect(screen.queryByRole("button", { name: "채팅으로 보내기" })).toBeNull();
});

test("대화와 보드 채팅방에 이름과 주소를 보낸다. 한 방에는 한 번만 보내고, 실패하면 다시 보낼 수 있다", async () => {
  open();
  fireEvent.click(button("채팅으로 보내기"));
  const list = await screen.findByRole("list", { name: "채팅으로 보내기" });
  const sendTo = (name: RegExp) => within(within(list).getByText(name).closest("li") as HTMLElement).getByRole("button");
  fireEvent.click(sendTo(/윤서준/));
  await waitFor(() => expect(sendTo(/윤서준/)).toHaveTextContent("보냄"));
  expect(sendTo(/윤서준/)).toBeDisabled();
  expect(mockTalk).toHaveBeenCalledWith({ params: { roomId: "r1" }, data: { content: `주간 회의록\n${URL_}` } });

  mockBoardTalk.mockRejectedValueOnce(new Error("x"));
  fireEvent.click(sendTo(/1반/));
  await waitFor(() => expect(mockAlertError).toHaveBeenCalled());
  expect(sendTo(/1반/)).toBeEnabled();
  fireEvent.click(sendTo(/1반/));
  await waitFor(() => expect(sendTo(/1반/)).toHaveTextContent("보냄"));
  expect(mockBoardTalk).toHaveBeenLastCalledWith({ params: { boardId: "b1", roomId: "r2" }, data: { content: `주간 회의록\n${URL_}` } });
});
