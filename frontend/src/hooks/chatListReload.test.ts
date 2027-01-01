import { renderHook } from "@testing-library/react";
import useAPIv2 from "hooks/useAPIv2";
import useChatThreadAPI from "hooks/useChatThreadAPI";
import { subscribeChatRoomsReload } from "utils/chatRoomsReload";

const mockWrite = jest.fn();
jest.mock("hooks/useDatabase", () => ({
  __esModule: true,
  default: () => ({ C: mockWrite, R: mockWrite, U: mockWrite, D: mockWrite }),
}));

const api = () => renderHook(() => ({ ...useAPIv2(), thread: useChatThreadAPI() })).result.current;
const room = { boardId: "b", roomId: "r", messageId: "m" };
const data = { content: "안녕" };

describe("내가 쓴 글이 메시지 목록의 미리보기에 바로 보인다", () => {
  const reloaded = jest.fn();
  let stop = () => {};
  beforeEach(() => {
    mockWrite.mockReset().mockResolvedValue({ message: {} });
    reloaded.mockReset();
    stop = subscribeChatRoomsReload(reloaded);
  });
  afterEach(() => stop());

  it.each<[string, () => Promise<unknown>]>([
    ["보드 채팅 보내기", () => api().BoardChatAPI.CBoardChatMessage({ params: room, data })],
    ["보드 채팅 지우기", () => api().BoardChatAPI.DBoardChatMessage({ params: room })],
    ["1:1 보내기", () => api().ChatAPI.CChatMessage({ params: room, data })],
    ["1:1 지우기", () => api().ChatAPI.DChatMessage({ params: room })],
    ["1:1 고치기", () => api().thread.UChatMessage({ params: room, data })],
  ])("%s", async (_name, write) => {
    await write();
    expect(reloaded).toHaveBeenCalledTimes(1);
  });

  it("보내지 못했으면 목록을 다시 부르지 않는다", async () => {
    mockWrite.mockRejectedValue(new Error("offline"));
    await expect(api().BoardChatAPI.CBoardChatMessage({ params: room, data })).rejects.toThrow("offline");
    expect(reloaded).not.toHaveBeenCalled();
  });

  it("스레드 답글은 미리보기가 아니라 목록을 부르지 않는다", async () => {
    await api().thread.CBoardChatThreadReply({ params: room, data });
    expect(reloaded).not.toHaveBeenCalled();
  });
});
