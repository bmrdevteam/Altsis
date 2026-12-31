/**
 * 챗봇 지시의 끝에 싣는 지금 시각과 이번 주·다음 주 달력. 이 줄이 없어 캘린더에 일정을 실어 주고도 「오늘 날짜는 확인할 수 없어서」
 * 오늘 일정을 고르지 못했다(2026-12-31 피클 133묶음). 턴마다 바뀌는 글이라 맨 끝에 둔다(앞부분은 제공자 캐시에 맞는다).
 */
import { schoolTimeZone } from "../utils/schoolTime.js";
import { seoulNowLabel } from "./alterAgentProtocol.js";
import { calendarLines } from "../alter/core/koDates.js";

const DIRECT = "1:1";
/** 읽기를 끈 학교에서 1:1 메시지를 물으면 까닭을 몰라 「지금 화면에서는 볼 수 없습니다」라고 했다(#3223 136묶음). 그 말을 한 턴에만 적는다. */
const DIRECT_CLOSED = `

[1:1 메시지]
받은 1:1 메시지는 이 학교에서 「1:1 메시지 읽기」가 꺼져 있어 Alter가 읽지 못합니다. 에이전트로 넘겨도 같습니다. 메시지를 읽거나 정리해 달라는 말이면 넘김 표시를 적지 말고, 이 까닭과 아카데미 관리자가 「플랜」의 「Alter 기능」에서 켤 수 있다는 것만 두 문장으로 답하세요. 화면 때문이라고 하지 말고, 화면의 다른 자료를 대신 말하지 마세요.`;
const directNote = (academy, message) => (academy && academy.alterDmReadEnabled !== true && String(message).includes(DIRECT) ? DIRECT_CLOSED : "");

export const chatNowNote = ({ academy, message = "", now = new Date() } = {}) => {
  const zone = schoolTimeZone({ academy });
  return `[지금]\n${seoulNowLabel(now, zone)}\n${calendarLines(now, { zone })}${directNote(academy, message)}`;
};
