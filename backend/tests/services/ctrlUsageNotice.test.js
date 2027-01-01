/** 이번 달 Alt가 한도의 80%를 넘는 순간에만 관리자에게 알린다. */
import { crossedCtrlWarning, notifyCtrlUsage } from "../../src/services/ctrlUsageNotice.js";

const mockSend = jest.fn();
const mockFind = jest.fn();
jest.mock("../../src/services/notifications.js", () => ({ sendAutoNotification: (args) => mockSend(args) }));
jest.mock("../../src/models/index.js", () => ({
  User: () => ({ find: (query) => ({ select: () => ({ lean: () => mockFind(query) }) }) }),
}));

const academy = (usedTokens, ctrl = {}) => ({ academyId: "a1", plans: { ctrl: { enabled: true, tokenLimit: 1_000_000, usedTokens, ...ctrl } } });

beforeEach(() => {
  mockSend.mockReset().mockResolvedValue([]);
  mockFind.mockReset().mockResolvedValue([
    { _id: "u1", userId: "admin1", userName: "관리자", auth: "admin" },
    { _id: "u2", userId: "head1", userName: "학교관리자", auth: "member", schools: [{ school: "s1", schoolAuth: "manager" }] },
    { _id: "u3", userId: "old1", userName: "맡은학교없음", auth: "manager", schools: [{ school: "s1", schoolAuth: "member" }] },
  ]);
});

test("80% 선을 넘긴 그 요청만 참이다", () => {
  const at = (usedTokens, delta, tokenLimit = 100) => crossedCtrlWarning({ tokenLimit, usedTokens, delta });
  expect(at(79, 10)).toBe(false);
  expect(at(80, 1)).toBe(true);
  expect(at(120, 60)).toBe(true);
  expect(at(85, 5)).toBe(false);
  expect(at(85, 85, null)).toBe(false);
});

test("관리자에게 쓴 양과 한도를 Alt로 알린다", async () => {
  await notifyCtrlUsage(academy(810_000), 20_000);
  expect(mockSend).toHaveBeenCalledTimes(1);
  expect(mockSend.mock.calls[0][0]).toMatchObject({
    academyId: "a1",
    toUserList: [
      { user: "u1", userId: "admin1", userName: "관리자" },
      { user: "u2", userId: "head1", userName: "학교관리자" },
    ],
    description: "100 Alt 중 81 Alt를 썼습니다. 다 쓰면 다음 달 1일까지 Alter가 멈춥니다.",
  });
  await notifyCtrlUsage(academy(830_000), 20_000);
  await notifyCtrlUsage(academy(810_000, { enabled: false }), 20_000);
  expect(mockSend).toHaveBeenCalledTimes(1);
});

test("알림이 실패해도 사용량 기록은 이어진다", async () => {
  mockSend.mockRejectedValue(new Error("x"));
  await expect(notifyCtrlUsage(academy(810_000), 20_000)).resolves.toBeUndefined();
});
