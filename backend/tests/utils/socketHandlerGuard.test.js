import { EventEmitter } from "events";
import { guardSocketHandlers } from "../../src/utils/socketHandlerGuard.js";
import { chatRoomTarget } from "../../src/utils/socketAuth.js";

/** 처리기를 붙일 수 있는 소켓 하나와 기록. */
const guarded = () => {
  const errors = [];
  const socket = new EventEmitter();
  const io = { use: (middleware) => middleware(socket, () => {}) };
  guardSocketHandlers(io, "Chat", { error: (message) => errors.push(message) });
  return { socket, errors };
};

describe("guardSocketHandlers", () => {
  test("처리기가 던져도 밖으로 나오지 않고 기록하며, 다음 사건은 그대로 돈다", () => {
    const { socket, errors } = guarded();
    const seen = [];
    socket.on("leave_room", (data) => seen.push(data.roomId));
    expect(() => socket.emit("leave_room", null)).not.toThrow();
    socket.emit("leave_room", { roomId: "a" });
    expect(seen).toEqual(["a"]);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("[WS:Chat] leave_room");
  });

  test("async 처리기의 거부도 기록한다", async () => {
    const { socket, errors } = guarded();
    socket.on("join", async () => {
      throw new Error("끊김");
    });
    socket.emit("join");
    await new Promise((done) => setTimeout(done, 0));
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("끊김");
  });

  test("인자와 this를 그대로 넘기고, once와 off가 듣는다", () => {
    const { socket } = guarded();
    const calls = [];
    const handler = function handler(...args) {
      calls.push([this === socket, ...args]);
    };
    socket.on("typing", handler);
    socket.emit("typing", 1, 2);
    socket.off("typing", handler);
    socket.emit("typing", 3);
    socket.once("typing", handler);
    socket.emit("typing", 4);
    socket.emit("typing", 5);
    expect(calls).toEqual([[true, 1, 2], [true, 4]]);
  });
});

describe("chatRoomTarget", () => {
  test("글자인 방 id만 방 이름이 된다", () => {
    expect(chatRoomTarget({ roomId: "abc" })).toBe("room:abc");
    for (const data of [undefined, null, 0, "", "abc", {}, { roomId: "" }, { roomId: 1 }, { roomId: null }, { roomId: ["a"] }, { roomId: { toString: 1, valueOf: 1 } }]) {
      expect(chatRoomTarget(data)).toBe(null);
    }
  });
});
