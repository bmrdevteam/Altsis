/**
 * 챗봇 지시의 끝에 싣는 지금 시각과 이번 주·다음 주 달력. 이 줄이 없어 캘린더에 일정을 실어 주고도 「오늘 날짜는 확인할 수 없어서」
 * 오늘 일정을 고르지 못했다(2026-12-31 피클 133묶음). 턴마다 바뀌는 글이라 맨 끝에 둔다(앞부분은 제공자 캐시에 맞는다).
 */
import { schoolTimeZone } from "../utils/schoolTime.js";
import { seoulNowLabel } from "./alterAgentProtocol.js";
import { calendarLines } from "../alter/core/koDates.js";

export const chatNowNote = ({ academy, now = new Date() } = {}) => {
  const zone = schoolTimeZone({ academy });
  return `[지금]\n${seoulNowLabel(now, zone)}\n${calendarLines(now, { zone })}`;
};
