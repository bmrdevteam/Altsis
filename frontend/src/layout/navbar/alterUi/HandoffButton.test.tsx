import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import HandoffButton from "./HandoffButton";
import { handoffOf } from "./handoff";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mockDb = { R: jest.fn(), C: jest.fn(), U: jest.fn(), D: jest.fn() };
jest.mock("hooks/useDatabase", () => () => mockDb);

let root: Root;
let container: HTMLDivElement;
const flush = async () => {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
};
const click = async (name: string) => {
  const target = Array.from(container.querySelectorAll("button")).find((el) => el.textContent?.trim() === name)!;
  await act(async () => {
    target.click();
  });
  await flush();
};

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

it("단추 값은 서버 메시지 id가 있어야 만든다", () => {
  expect(handoffOf({ kind: "document" })).toBeNull();
  expect(handoffOf({ kind: "document" }, "m1")).toEqual({ kind: "document", messageId: "m1", requestId: undefined });
  expect(handoffOf({ kind: "activity", messageId: "m2", requestId: "req_1" })).toEqual({ kind: "activity", messageId: "m2", requestId: "req_1" });
  expect(handoffOf(null, "m1")).toBeNull();
});

it("나갈 글을 먼저 보여 주고, 본 글의 지문으로 요청함에 넣는다", async () => {
  mockDb.R.mockResolvedValue({
    open: true,
    sent: null,
    preview: { kind: "document", kindLabel: "문서", title: "안내", brief: "학생 학부모님께 보낼 안내문", target: {}, masked: 1 },
    fingerprint: "fp1",
  });
  mockDb.C.mockResolvedValue({ request: { id: "req_1", pagePath: "/inbox/altsis_irq_eval.x" }, version: 2 });
  await act(async () => {
    root.render(<HandoffButton handoff={{ kind: "document", messageId: "m1" }} />);
  });
  await click("내 AI에 맡기기");
  expect(mockDb.R).toHaveBeenCalledWith({ location: "ai/alter/inbox/handoff/m1" });
  expect(container.textContent).toContain("학생 이름·번호 1곳을 가렸어요");
  expect(container.textContent).toContain("학생 학부모님께 보낼 안내문");
  await click("요청함에 넣기");
  expect(mockDb.C).toHaveBeenCalledWith({ location: "ai/alter/inbox/handoff/m1", data: { fingerprint: "fp1" } });
  expect(container.textContent).toContain("요청함에 넣었어요");
  expect(container.querySelector('a[href="/inbox/altsis_irq_eval.x"]')).not.toBeNull();
});

it("요청함이 꺼져 있으면 넣는 단추 없이 켜는 곳을 알린다", async () => {
  mockDb.R.mockResolvedValue({ open: false, sent: null, preview: { kind: "document", kindLabel: "문서", title: "", brief: "x", target: {}, masked: 0 }, fingerprint: "f" });
  await act(async () => {
    root.render(<HandoffButton handoff={{ kind: "document", messageId: "m1" }} />);
  });
  await click("내 AI에 맡기기");
  expect(container.textContent).toContain("요청함이 꺼져 있어요");
  expect(Array.from(container.querySelectorAll("button")).map((el) => el.textContent)).not.toContain("요청함에 넣기");
});

it("작업 전에 맡기기를 고른 답은 누르지 않아도 나갈 글을 바로 펼친다", async () => {
  mockDb.R.mockReset();
  mockDb.R.mockResolvedValue({ open: true, sent: null, preview: { kind: "document", kindLabel: "문서", title: "", brief: "체험학습 안내문", target: {}, masked: 0 }, fingerprint: "f" });
  expect(handoffOf({ kind: "document", messageId: "m3", direct: true })).toEqual({ kind: "document", messageId: "m3", direct: true });
  await act(async () => {
    root.render(<HandoffButton handoff={{ kind: "document", messageId: "m3", direct: true }} />);
  });
  await flush();
  expect(mockDb.R).toHaveBeenCalledTimes(1);
  expect(container.textContent).toContain("체험학습 안내문");
  expect(Array.from(container.querySelectorAll("button")).map((el) => el.textContent)).toContain("요청함에 넣기");
});
