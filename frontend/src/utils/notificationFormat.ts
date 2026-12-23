/** 알림·리마인더 시간 표시 (종 메뉴와 일정 패널이 함께 쓴다) */

/**
 * 알림이 생긴 때. 서버가 date를 9시간 뒤로 적던 때가 있어(#2573), 늘 맞는 createdAt을 먼저 쓴다.
 * createdAt이 없는 알림만 date로 본다.
 */
export function notificationCreatedAt(notification: {
  createdAt?: Date | string;
  date?: Date | string;
}): Date | string {
  return notification.createdAt ?? notification.date ?? new Date();
}

export function formatNotificationTime(date: Date | string): string {
  const now = new Date();
  const d = new Date(date);
  const diffMs = now.getTime() - d.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  const diffHour = Math.floor(diffMs / 3600000);
  const diffDay = Math.floor(diffMs / 86400000);

  if (diffMin < 1) return "방금";
  if (diffMin < 60) return `${diffMin}분 전`;
  if (diffHour < 24) return `${diffHour}시간 전`;
  if (diffDay < 7) return `${diffDay}일 전`;

  const month = d.getMonth() + 1;
  const day = d.getDate();
  return `${month}/${day}`;
}

/** 알림이 얼마나 전에 왔는지(「3시간 전」). 생긴 때는 notificationCreatedAt이 정한다. */
export function formatNotificationAge(
  notification: Parameters<typeof notificationCreatedAt>[0]
): string {
  return formatNotificationTime(notificationCreatedAt(notification));
}

export function formatTimeUntil(date: Date | string): string {
  const now = new Date();
  const d = new Date(date);
  const diffMs = d.getTime() - now.getTime();

  if (diffMs <= 0) return "지금";

  const diffMin = Math.floor(diffMs / 60000);
  const diffHour = Math.floor(diffMs / 3600000);

  if (diffMin < 1) return "1분 이내";
  if (diffMin < 60) return `${diffMin}분 후`;
  if (diffHour < 24) {
    const remainMin = diffMin % 60;
    if (remainMin === 0) return `${diffHour}시간 후`;
    return `${diffHour}시간 ${remainMin}분 후`;
  }

  const month = d.getMonth() + 1;
  const day = d.getDate();
  const hour = d.getHours();
  const minute = String(d.getMinutes()).padStart(2, "0");
  const ampm = hour < 12 ? "오전" : "오후";
  const h12 = hour % 12 || 12;
  return `${month}/${day} ${ampm} ${h12}:${minute}`;
}

export function formatEventTime(date: Date | string): string {
  const d = new Date(date);
  const hour = d.getHours();
  const minute = String(d.getMinutes()).padStart(2, "0");
  const ampm = hour < 12 ? "오전" : "오후";
  const h12 = hour % 12 || 12;
  return `${ampm} ${h12}:${minute}`;
}
