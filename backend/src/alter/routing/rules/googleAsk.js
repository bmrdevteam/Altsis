/**
 * 사용자가 연결한 구글 캘린더·드라이브를 짚은 말. No domain imports.
 *
 * 구글 도구(get_google_calendar, create_google_calendar_event, get_google_drive_file)는 에이전트만 갖고 있다.
 * 한 번에 답하는 작은 스킬(runners/chat의 *Delegate.js)은 Altsis 자료만 읽어, 이 말을 먼저 받으면
 * 「구글 캘린더 일정 알려 줘」에 Altsis 일정을 구글 일정처럼 답하고, 고른 드라이브 파일은 첨부가 없다며 읽지 못했다(2027-01-02 실제 연결 시험).
 * 스킬마다 따로 막지 않고 이 판정 하나를 run.js와 requiredReads.js가 함께 쓴다.
 */
const GOOGLE_PLACE = /(?:구글|google)\s*(?:캘린더|달력|일정|드라이브|calendar|drive)/i;

export const namesGoogle = (message) => GOOGLE_PLACE.test(String(message || ""));
