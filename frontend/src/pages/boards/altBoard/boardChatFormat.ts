import { TChatMessage } from "types/chat";
import { intlLocale } from "i18n/format";

/** 보드 채팅 말풍선의 날짜·시간·묶음 계산 */

export const formatFileSize = (bytes: number): string => {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / (1024 * 1024)).toFixed(1) + " MB";
};

export const formatTime = (dateStr: string) =>
  new Date(dateStr).toLocaleTimeString(intlLocale(), { hour: "2-digit", minute: "2-digit" });

export const formatDate = (dateStr: string) =>
  new Date(dateStr).toLocaleDateString(intlLocale(), {
    year: "numeric",
    month: "long",
    day: "numeric",
    weekday: "short",
  });

export const isSameDay = (a: string, b: string) => {
  const da = new Date(a);
  const db = new Date(b);
  return (
    da.getFullYear() === db.getFullYear() &&
    da.getMonth() === db.getMonth() &&
    da.getDate() === db.getDate()
  );
};

/** 같은 사람이 2분 안에 이어 보낸 메시지는 한 묶음 */
export const isGroupStart = (msg: TChatMessage, prevMsg?: TChatMessage) => {
  if (!prevMsg) return true;
  if (prevMsg.sender !== msg.sender) return true;
  if (prevMsg.messageType === "system") return true;
  const diff = new Date(msg.createdAt).getTime() - new Date(prevMsg.createdAt).getTime();
  return diff > 2 * 60 * 1000;
};

/** 다시 연결한 뒤 받은 최근 메시지를 지금 목록에 합친다(같은 id는 새 값, 시간순). */
export const mergeMessages = (current: TChatMessage[], latest: TChatMessage[]) => {
  const byId = new Map(current.map((m) => [m._id, m]));
  for (const m of latest) byId.set(m._id, m);
  return Array.from(byId.values()).sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );
};

/** 사진만 보낸 메시지의 본문으로 저장되는 글. 화면 문구가 아니라 저장 값이라 화면 언어를 따르지 않는다. */
export const IMAGE_MESSAGE_CONTENT = "[이미지]";
