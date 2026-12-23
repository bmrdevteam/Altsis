import { formatEventTime, formatNotificationTime, notificationCreatedAt } from "./notificationFormat";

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

describe("formatEventTime", () => {
  // 화면 언어의 Intl로 만들지만 한국어 화면은 전과 같은 글자여야 한다(#2687)
  test.each([
    [0, 5, "오전 12:05"],
    [10, 30, "오전 10:30"],
    [12, 0, "오후 12:00"],
    [15, 7, "오후 3:07"],
  ])("%i시 %i분 → %s", (hour, minute, expected) => {
    expect(formatEventTime(new Date(2026, 11, 23, hour, minute))).toBe(expected);
  });
});
