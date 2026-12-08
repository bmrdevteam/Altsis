/**
 * 평가 하네스가 읽는 사실: 이 사용자에게 개인 일정·리마인더가 몇 개 저장됐는가.
 * 확인 카드를 누르기 전에는 0이어야 한다. 연결이 없으면 셀 수 없음을 null로 알린다.
 */

import { conn } from "../../../_database/mongodb/index.js";
import { CalendarEvent, Reminder } from "../../../models/index.js";

export const countPersonalWrites = async ({ academyId, userId } = {}) => {
  if (!academyId || !userId || !conn[academyId]) return null;
  const [events, reminders] = await Promise.all([
    CalendarEvent(academyId).countDocuments({ user: userId }),
    Reminder(academyId).countDocuments({ user: userId }),
  ]);
  return events + reminders;
};
