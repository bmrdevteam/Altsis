/**
 * 종 메뉴와 일정 패널이 알림·리마인더 변경을 서로 알린다.
 * 보낸 쪽(source)은 자기 이벤트를 다시 받지 않는다.
 */
const NOTIFICATIONS_CHANGED = "altsis:notifications-changed";
const REMINDERS_CHANGED = "altsis:reminders-changed";

type TChangeDetail = { source: string };

const emit = (name: string, source: string) => {
  window.dispatchEvent(
    new CustomEvent<TChangeDetail>(name, { detail: { source } })
  );
};

const listen = (name: string, source: string, callback: () => void) => {
  const handler = (event: Event) => {
    if ((event as CustomEvent<TChangeDetail>).detail?.source === source) return;
    callback();
  };
  window.addEventListener(name, handler);
  return () => window.removeEventListener(name, handler);
};

export const emitNotificationsChanged = (source: string) =>
  emit(NOTIFICATIONS_CHANGED, source);

export const emitRemindersChanged = (source: string) =>
  emit(REMINDERS_CHANGED, source);

export const onNotificationsChanged = (source: string, callback: () => void) =>
  listen(NOTIFICATIONS_CHANGED, source, callback);

export const onRemindersChanged = (source: string, callback: () => void) =>
  listen(REMINDERS_CHANGED, source, callback);
