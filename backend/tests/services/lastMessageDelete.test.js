import { syncLastMessageWithDelete } from "../../src/services/boardChatMessageEdit.js";

// #2704: 마지막 글을 지워도 목록 미리보기에 지운 글이 남았다(createdAt과 sentAt 비교가 맞는 일이 없음).
const Messages = (latestId) => ({ findOne: () => ({ sort: () => ({ select: () => ({ lean: async () => (latestId ? { _id: latestId } : null) }) }) }) });

test("마지막 글을 지우면 미리보기를 바꾸고, 앞 글이나 스레드 답글이면 그대로 둔다", async () => {
  let saved = 0;
  const room = () => ({ _id: "r", lastMessage: { content: "잘못 보낸 글" }, save: async () => (saved += 1) });
  const last = room();
  expect(await syncLastMessageWithDelete({ Messages: Messages("m2"), room: last, message: { _id: "m2" } })).toBe(true);
  expect(last.lastMessage.content).toBe("삭제된 메시지");
  expect(saved).toBe(1);
  const earlier = room();
  expect(await syncLastMessageWithDelete({ Messages: Messages("m2"), room: earlier, message: { _id: "m1" } })).toBe(false);
  expect(earlier.lastMessage.content).toBe("잘못 보낸 글");
  expect(await syncLastMessageWithDelete({ Messages: Messages("m3"), room: room(), message: { _id: "m3", threadParent: "p" } })).toBe(false);
});
