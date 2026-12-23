import { formatNotificationTime, notificationCreatedAt } from "./notificationFormat";

describe("알림이 생긴 때 (#2573)", () => {
  const now = Date.now();
  const sevenHoursAgo = new Date(now - 7 * 3600000).toISOString();
  // 예전 서버가 적던 값: 실제보다 9시간 뒤
  const shifted = new Date(now + 2 * 3600000).toISOString();

  test("date가 9시간 어긋난 옛 알림도 createdAt으로 맞게 센다", () => {
    const at = notificationCreatedAt({ createdAt: sevenHoursAgo, date: shifted });
    expect(at).toBe(sevenHoursAgo);
    expect(formatNotificationTime(at)).toBe("7시간 전");
    // 고치기 전에는 date를 읽어 「방금」으로 보였다
    expect(formatNotificationTime(shifted)).toBe("방금");
  });

  test("createdAt이 없는 알림만 date로 본다", () => {
    expect(notificationCreatedAt({ date: sevenHoursAgo })).toBe(sevenHoursAgo);
  });
});
