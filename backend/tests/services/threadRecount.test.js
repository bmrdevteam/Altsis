import { recountThreadAfterDelete } from "../../src/services/boardChatThreads.js";

// #2665: 답글을 지워도 원글의 「답글 1개」가 남았다. 남은 답글로 다시 세고 방 사람 모두에게 알린다.
test("지운 답글이면 남은 답글로 다시 세고 thread_count를 보낸다", async () => {
  const calls = [];
  const Messages = {
    countDocuments: async (query) => (calls.push(["count", query]), 0),
    updateOne: async (filter, update) => calls.push(["update", filter, update]),
  };
  const sent = [];
  const room = { _id: "room1", participants: [{ userId: "a" }] };
  const count = await recountThreadAfterDelete({ Messages, room, message: { threadParent: "p1" }, emit: (args) => sent.push(args) });
  expect(count).toBe(0);
  expect(calls[0][1]).toEqual({ threadParent: "p1", isDeleted: { $ne: true } });
  expect(calls[1]).toEqual(["update", { _id: "p1" }, { $set: { threadReplyCount: 0 } }]);
  expect(sent[0]).toMatchObject({ event: "thread_count", payload: { room: "room1", parentId: "p1", threadReplyCount: 0 } });
  expect(await recountThreadAfterDelete({ Messages, room, message: {}, emit: () => sent.push(1) })).toBeNull();
});
