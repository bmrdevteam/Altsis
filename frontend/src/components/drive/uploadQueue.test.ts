import { DriveAPI } from "hooks/useDriveAPI";
import { FILE_LIMIT_BYTES } from "./driveView";
import { isBusy, uploadQueue } from "./uploadQueue";

jest.mock("hooks/useDriveAPI", () => ({ DriveAPI: { CFile: jest.fn(), CVersion: jest.fn() } }));

const to = { space: "me", parent: null };
const file = (name: string, size = 3) => Object.defineProperty(new File(["abc"], name), "size", { value: size });
const fresh = (name: string, size?: number) => ({ file: file(name, size), to, way: { kind: "new" as const, keepBoth: true } });
const states = () => uploadQueue.read().map(({ state }) => state);
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

/** 보낸 것마다 끝낼 수 있는 손잡이 */
let sent: { name: string; signal: AbortSignal; done: () => void; fail: (err: unknown) => void }[];
beforeEach(() => {
  sent = [];
  const hold = (name: string, signal: AbortSignal) =>
    new Promise<{ item: object }>((resolve, reject) => {
      signal.addEventListener("abort", () => reject(new Error("canceled")));
      sent.push({ name, signal, done: () => resolve({ item: {} }), fail: reject });
    });
  (DriveAPI.CFile as jest.Mock).mockImplementation((_to, { name }, { signal }) => hold(name, signal));
  (DriveAPI.CVersion as jest.Mock).mockImplementation((id, _file, { signal }) => hold(id, signal));
});
afterEach(async () => {
  uploadQueue.read().forEach(({ id }) => uploadQueue.cancel(id));
  await settle();
});

it("동시에 3개씩 보내고, 하나가 끝나면 다음을 보낸다", async () => {
  uploadQueue.add(["a", "b", "c", "d"].map((name) => fresh(name)));
  expect(states()).toEqual(["sending", "sending", "sending", "waiting"]);
  sent[0].done();
  await settle();
  expect(states()).toEqual(["done", "sending", "sending", "sending"]);
});

it("하나가 실패해도 나머지는 계속하고, 까닭을 남기며, 다시 보낼 수 있다", async () => {
  uploadQueue.add([fresh("a"), fresh("b")]);
  sent[0].fail({ response: { data: { message: "DRIVE_USER_LIMIT" } } });
  sent[1].done();
  await settle();
  expect(uploadQueue.read()[0]).toMatchObject({ state: "failed", error: "DRIVE_USER_LIMIT" });
  expect(states()[1]).toBe("done");
  uploadQueue.retry(uploadQueue.read()[0].id);
  sent[2].fail(new Error("Network Error"));
  await settle();
  expect(uploadQueue.read()[0].error).toBe("DRIVE_UPLOAD_LOST");
});

it("50MB가 넘으면 보내지 않는다", () => {
  uploadQueue.add([fresh("ok", FILE_LIMIT_BYTES), fresh("big", FILE_LIMIT_BYTES + 1)]);
  expect(sent.map(({ name }) => name)).toEqual(["ok"]);
  expect(uploadQueue.read()[1]).toMatchObject({ state: "failed", error: "DRIVE_FILE_TOO_BIG" });
});

it("취소하면 요청을 끊고 줄에서 빼며, 치우기는 보내는 중인 것을 남긴다", async () => {
  uploadQueue.add([fresh("a"), { file: file("b"), to, way: { kind: "version", id: "v1" } }, fresh("big", FILE_LIMIT_BYTES + 1)]);
  expect(sent.map(({ name }) => name)).toEqual(["a", "v1"]);
  uploadQueue.cancel(uploadQueue.read()[0].id);
  expect(sent[0].signal.aborted).toBe(true);
  uploadQueue.clear();
  await settle();
  expect(states()).toEqual(["sending"]);
  expect(isBusy(uploadQueue.read())).toBe(true);
});
