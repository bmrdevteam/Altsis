import { client } from "../../src/_database/redis/index.js";
import {
  acquireArchiveBulkLock,
  archiveBulkLockKey,
  ArchiveBulkLockError,
  readArchiveBulkLock,
  releaseArchiveBulkLock,
  renewArchiveBulkLock,
} from "../../src/services/archiveBulkLock.js";

jest.mock("../../src/_database/redis/index.js", () => ({
  client: {
    v4: {
      set: jest.fn(),
      get: jest.fn(),
      del: jest.fn(),
    },
  },
}));

const academyId = "garisan";
const schoolId = "646cd5e33080ffb2799c2bcc";
const label = "인적 사항";

describe("archiveBulkLock", () => {
  /** @type {Map<string, string>} */
  let store;

  beforeEach(() => {
    store = new Map();
    client.v4.set.mockImplementation(async (key, value, options) => {
      if (options?.NX && store.has(key)) return null;
      if (options?.XX && !store.has(key)) return null;
      store.set(key, value);
      return "OK";
    });
    client.v4.get.mockImplementation(async (key) => store.get(key) ?? null);
    client.v4.del.mockImplementation(async (key) => {
      const had = store.delete(key);
      return had ? 1 : 0;
    });
  });

  test("비어 있으면 선점한다", async () => {
    const result = await acquireArchiveBulkLock({
      academyId,
      schoolId,
      label,
      userId: "user-a",
      userName: "김관리",
    });

    expect(result.acquired).toBe(true);
    expect(result.lockId).toEqual(expect.any(String));
    const stored = await readArchiveBulkLock({ academyId, schoolId, label });
    expect(stored).toEqual({
      userId: "user-a",
      userName: "김관리",
      lockId: result.lockId,
    });
    expect(store.has(archiveBulkLockKey(academyId, schoolId, label))).toBe(
      true
    );
  });

  test("다른 사용자가 잡힌 잠금은 거절한다", async () => {
    await acquireArchiveBulkLock({
      academyId,
      schoolId,
      label,
      userId: "user-a",
      userName: "김관리",
    });
    const setCallsBefore = client.v4.set.mock.calls.length;

    const result = await acquireArchiveBulkLock({
      academyId,
      schoolId,
      label,
      userId: "user-b",
      userName: "이선생",
    });

    expect(result.acquired).toBe(false);
    expect(result.holderName).toBe("김관리");
    expect(client.v4.set.mock.calls.length).toBe(setCallsBefore + 1);
    const stored = await readArchiveBulkLock({ academyId, schoolId, label });
    expect(stored.userId).toBe("user-a");
  });

  test("같은 사용자는 새 lockId로 이어받는다", async () => {
    const first = await acquireArchiveBulkLock({
      academyId,
      schoolId,
      label,
      userId: "user-a",
      userName: "김관리",
    });
    const second = await acquireArchiveBulkLock({
      academyId,
      schoolId,
      label,
      userId: "user-a",
      userName: "김관리",
    });

    expect(second.acquired).toBe(true);
    expect(second.lockId).not.toBe(first.lockId);
    const renewed = await renewArchiveBulkLock({
      academyId,
      schoolId,
      label,
      userId: "user-a",
      lockId: first.lockId,
    });
    expect(renewed.renewed).toBe(false);
    const current = await renewArchiveBulkLock({
      academyId,
      schoolId,
      label,
      userId: "user-a",
      lockId: second.lockId,
    });
    expect(current.renewed).toBe(true);
  });

  test("lockId가 다르면 해제하지 않는다", async () => {
    const held = await acquireArchiveBulkLock({
      academyId,
      schoolId,
      label,
      userId: "user-a",
      userName: "김관리",
    });

    const skipped = await releaseArchiveBulkLock({
      academyId,
      schoolId,
      label,
      lockId: "other-lock",
    });
    expect(skipped.released).toBe(false);
    expect(client.v4.del).not.toHaveBeenCalled();

    const released = await releaseArchiveBulkLock({
      academyId,
      schoolId,
      label,
      lockId: held.lockId,
    });
    expect(released.released).toBe(true);
    expect(
      await readArchiveBulkLock({ academyId, schoolId, label })
    ).toBeNull();
  });

  test("Redis 오류는 잠금 불가로 올린다", async () => {
    client.v4.get.mockRejectedValue(new Error("redis down"));
    await expect(
      readArchiveBulkLock({ academyId, schoolId, label })
    ).rejects.toBeInstanceOf(ArchiveBulkLockError);
  });
});
