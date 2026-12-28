/**
 * 「준비 일정표 만들어 줘」는 표가 든 문서를 달라는 말이지 알림이나 캘린더 일정을 저장하라는 말이 아니다. No domain imports.
 * 지난 측정 28번 가운데 12번은 부탁하지 않은 리마인더 넷을 함께 만들려 했고, 3번은 문서도 없었다(chain1 ch-12d 3턴).
 */
const TABLES = "일정표|계획표|점검표|준비표|시간표|체크리스트".split("|");
const MAKE = "만들|짜 |짜줘|써 |써줘|정리".split("|");
/** 저장하거나 알려 달라는 말. 하나라도 있으면 막지 않는다. */
const SAVE = "알림|알려|리마인|캘린더|달력|등록|저장|일정에|일정으로|일정도|챙겨".split("|");
const has = (text, words) => words.some((word) => text.includes(word));

/** 참이면 이번 턴에 리마인더·일정 만들기 도구를 싣지 않는다(돌려보내면 「알림 기능에서 오류가 났다」고 했다). */
export const asksTableOnly = (message) => {
  const text = `${String(message || "")} `;
  return has(text, TABLES) && has(text, MAKE) && !has(text, SAVE);
};
