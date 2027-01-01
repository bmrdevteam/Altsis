import type { beginTurn as TBegin, loadVoice as TLoad } from "./voiceWorker";

class FakeWorker extends EventTarget {
  static made: FakeWorker[] = [];
  sent: { type: string; turn?: number }[] = [];
  terminate = jest.fn();
  constructor() {
    super();
    FakeWorker.made.push(this);
  }
  postMessage(message: { type: string; turn?: number }) {
    this.sent.push(message);
  }
  say(data: unknown) {
    this.dispatchEvent(new MessageEvent("message", { data }));
  }
}

let beginTurn: typeof TBegin;
let loadVoice: typeof TLoad;
beforeEach(() => {
  jest.resetModules();
  FakeWorker.made = [];
  (globalThis as { Worker?: unknown }).Worker = FakeWorker;
  ({ beginTurn, loadVoice } = require("./voiceWorker"));
});

const load = async () => {
  const loaded = loadVoice();
  const [worker] = FakeWorker.made;
  worker.say({ type: "ready" });
  await loaded;
  return worker;
};

it("한 번만 올리고, 받는 만큼을 알린다", async () => {
  const onProgress = jest.fn();
  const loaded = loadVoice(onProgress);
  const [worker] = FakeWorker.made;
  worker.say({ type: "progress", done: 5, total: 10 });
  worker.say({ type: "ready" });
  await loaded;
  await loadVoice();
  expect(onProgress).toHaveBeenCalledWith(0.5);
  expect(FakeWorker.made).toHaveLength(1);
  expect(worker.sent.filter(({ type }) => type === "load")).toHaveLength(1);
});

it("마친 차례의 남은 말은 새 차례가 시작해도 제 주인에게 간다", async () => {
  const worker = await load();
  const first = { onEvents: jest.fn(), onError: jest.fn() };
  const second = { onEvents: jest.fn(), onError: jest.fn() };
  const ended = beginTurn(first).end();
  beginTurn(second);
  const [a, b] = worker.sent.filter(({ type }) => type === "start").map(({ turn }) => turn);
  worker.say({ type: "events", turn: a, events: ["남은 말"] });
  worker.say({ type: "stopped", turn: a });
  worker.say({ type: "events", turn: b, events: ["새 말"] });
  await ended;
  expect(first.onEvents.mock.calls).toEqual([[["남은 말"]]]);
  expect(second.onEvents.mock.calls).toEqual([[["새 말"]]]);
});

it("일꾼이 망가지면 까닭을 알리고, 다음에는 새로 띄운다", async () => {
  const worker = await load();
  const turn = { onEvents: jest.fn(), onError: jest.fn() };
  beginTurn(turn);
  worker.say({ type: "error", code: "failed" });
  expect(turn.onError).toHaveBeenCalledWith("failed");
  expect(worker.terminate).toHaveBeenCalled();
  void loadVoice();
  expect(FakeWorker.made).toHaveLength(2);
});

it("파일을 받지 못하면 거절하고, 다시 부르면 다시 받는다", async () => {
  const loaded = loadVoice();
  FakeWorker.made[0].say({ type: "error", code: "download" });
  await expect(loaded).rejects.toThrow("download");
  void loadVoice();
  expect(FakeWorker.made).toHaveLength(2);
});
