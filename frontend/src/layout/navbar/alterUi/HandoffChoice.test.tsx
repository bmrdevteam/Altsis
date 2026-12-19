import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import HandoffChoice, { resetHandoffAvailability } from "./HandoffChoice";
import type { THandoffKind } from "./handoff";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mockDb = { R: jest.fn(), C: jest.fn(), U: jest.fn(), D: jest.fn() };
jest.mock("hooks/useDatabase", () => () => mockDb);

let root: Root;
let container: HTMLDivElement;
const flush = async () => {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
};
const labels = () => Array.from(container.querySelectorAll("button")).map((el) => el.textContent?.trim());
const click = async (name: string) => {
  const target = Array.from(container.querySelectorAll("button")).find((el) => el.textContent?.trim() === name)!;
  await act(async () => {
    target.click();
  });
  await flush();
};

const Harness = ({ boardOpen, student, onPick }: { boardOpen: boolean; student?: boolean; onPick: (k: THandoffKind | null) => void }) => (
  <HandoffChoice value={null} onChange={onPick} seasonId="s1" boardOpen={boardOpen} student={student} />
);

beforeEach(() => {
  resetHandoffAvailability();
  mockDb.R.mockReset();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

it("요청함이 켜진 교사에게 작업 전 칩을 보이고, 보드를 연 화면에서만 보드 활동을 고르게 한다", async () => {
  mockDb.R.mockResolvedValue({ academyOn: true, setting: { enabled: true } });
  const picked: (THandoffKind | null)[] = [];
  await act(async () => {
    root.render(<Harness boardOpen={false} onPick={(k) => picked.push(k)} />);
  });
  await flush();
  expect(mockDb.R).toHaveBeenCalledWith({ location: "ai/alter/inbox?season=s1" });
  await click("내 AI에 맡기기");
  expect(labels()).toEqual(["문서로 맡기기", "닫기"]);
  await click("문서로 맡기기");
  expect(picked).toEqual(["document"]);

  await act(async () => {
    root.render(<Harness boardOpen onPick={(k) => picked.push(k)} />);
  });
  await click("내 AI에 맡기기");
  expect(labels()).toContain("보드 활동으로 맡기기");
});

it("켜진 칩은 고른 종류를 보이고 누르면 끈다", async () => {
  mockDb.R.mockResolvedValue({ academyOn: true, setting: { enabled: true } });
  const picked: (THandoffKind | null)[] = [];
  await act(async () => {
    root.render(<HandoffChoice value="activity" onChange={(k) => picked.push(k)} seasonId="s1" boardOpen inAsk />);
  });
  await flush();
  expect(container.textContent).toContain("내 AI에 맡기기 · 보드 활동");
  expect(container.textContent).toContain("개인 AI에 맡길 요청");
  await click("내 AI에 맡기기 · 보드 활동 ✕");
  expect(picked).toEqual([null]);
});

it("학원이 끄면 안 보이고, 학생에게는 묻지도 않으며, 내 요청함이 꺼져 있으면 켜는 곳을 알린다", async () => {
  mockDb.R.mockResolvedValue({ academyOn: false, setting: { enabled: false } });
  await act(async () => {
    root.render(<Harness boardOpen onPick={() => {}} />);
  });
  await flush();
  expect(labels()).toEqual([]);

  resetHandoffAvailability();
  mockDb.R.mockReset();
  await act(async () => {
    root.render(<Harness boardOpen student onPick={() => {}} />);
  });
  await flush();
  expect(mockDb.R).not.toHaveBeenCalled();
  expect(labels()).toEqual([]);

  resetHandoffAvailability();
  mockDb.R.mockResolvedValue({ academyOn: true, setting: { enabled: false } });
  await act(async () => {
    root.render(<Harness boardOpen={false} onPick={() => {}} />);
  });
  await flush();
  await click("내 AI에 맡기기");
  expect(container.textContent).toContain("요청함을 켜면 쓸 수 있어요");
  expect(labels()).toEqual(["닫기"]);
});
