import openedEditor from "./openedEditor";
import type { TSourceHandle } from "./SourceEditor";

const handle = (opened?: () => boolean) => ({ read: async () => "", opened }) as unknown as TSourceHandle;

afterEach(() => jest.restoreAllMocks());

test("열려 있으면 바로 준다", async () => {
  const now = handle();
  await expect(openedEditor({ current: now })).resolves.toBe(now);
});

test("엔진을 받는 중이면 다 열릴 때까지 기다린다", async () => {
  let looks = 0;
  const editor: { current: TSourceHandle | null } = { current: null };
  const got = openedEditor(editor);
  editor.current = handle(() => ++looks > 2);
  await expect(got).resolves.toBe(editor.current);
  expect(looks).toBeGreaterThan(2);
});

test("끝내 열리지 않으면 null", async () => {
  let at = 0;
  jest.spyOn(Date, "now").mockImplementation(() => (at += 10_000));
  await expect(openedEditor({ current: handle(() => false) })).resolves.toBeNull();
});
