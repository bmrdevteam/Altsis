import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import InboxRequestPage from "./InboxRequestPage";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mockDb = { R: jest.fn(), C: jest.fn(), U: jest.fn(), D: jest.fn() };
jest.mock("hooks/useDatabase", () => () => mockDb);

let root: Root;
let container: HTMLDivElement;
const token = "altsis_irq_eval." + "a".repeat(64);
const flush = async () => {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
};
const mount = async () => {
  await act(async () => {
    root.render(
      <MemoryRouter initialEntries={[`/inbox/${token}`]}>
        <Routes>
          <Route path="inbox/:token" element={<InboxRequestPage />} />
        </Routes>
      </MemoryRouter>,
    );
  });
  await flush();
};
const type = async (el: HTMLInputElement | HTMLTextAreaElement, value: string) => {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value);
  await act(async () => {
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
};

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  jest.clearAllMocks();
});

it("가린 요청 글을 보이고, 제목·본문 칸으로 초안을 돌려준다", async () => {
  mockDb.R.mockResolvedValue({
    kind: "document",
    kindLabel: "문서",
    title: "가정통신문",
    brief: "학생 학부모님께 보낼 체험학습 안내문",
    target: {},
    status: "waiting",
    guide: "「본문」에 마크다운 본문을 넣으세요.",
    accepting: true,
    fields: ["title", "content"],
  });
  mockDb.C.mockResolvedValue({ summary: "문서 초안을 선생님의 Alter 대화에 놓았습니다." });
  await mount();
  expect(mockDb.R).toHaveBeenCalledWith({ location: `ai/inbox-page/${encodeURIComponent(token)}` });
  expect(container.textContent).toContain("체험학습 안내문");
  const body = container.querySelector('textarea[name="content"]') as HTMLTextAreaElement;
  await type(body, "# 안내\n본문");
  await act(async () => {
    (container.querySelector('button[type="submit"]') as HTMLButtonElement).click();
  });
  await flush();
  const sent = mockDb.C.mock.calls[0][0];
  expect(sent.location).toBe(`ai/inbox-page/${encodeURIComponent(token)}`);
  expect(sent.data).toMatchObject({ title: "가정통신문", content: "# 안내\n본문" });
  expect(sent.data.idempotencyKey).toMatch(/^page-/);
  expect(container.textContent).toContain("확인을 눌러야 저장됩니다");
});

it("끝난 요청은 칸 없이 상태만 보인다", async () => {
  mockDb.R.mockResolvedValue({
    kind: "activity",
    kindLabel: "활동",
    title: "퀴즈",
    brief: "광합성 퀴즈",
    target: { board: "과학" },
    status: "returned",
    guide: "",
    accepting: false,
    fields: ["json"],
  });
  await mount();
  expect(container.textContent).toContain("돌아옴");
  expect(container.textContent).toContain("보드 「과학」");
  expect(container.querySelector("textarea")).toBeNull();
});
