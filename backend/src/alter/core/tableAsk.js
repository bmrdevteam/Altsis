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

/** 도구를 싣지 않은 턴에 「리마인더는 만들 수 없습니다」라고 부탁하지 않은 일을 못 한다고 했다(2026-12-29 측정 6번 중 4번). */
export const TABLE_ONLY =
  "사용자가 부탁한 것은 표가 든 문서 하나입니다. 문서로 만들고, 알림·리마인더·캘린더 등록은 부탁하지 않은 일이라 할 수 있다거나 없다고 말하지 않습니다. 앞에서 바뀐 날짜는 바뀐 값만 쓰고 옛 날짜는 적지 않습니다.";

const ALARM = "리마인더|알림".split("|");
const FOLLOWS = "리마인더|직접 등록".split("|");
const DENIES = "없|못|않".split("|");
/**
 * 안내를 받고도 네 번 중 두 번은 「리마인더는 제가 만들 수 없어 등록하지 못했습니다」라고 했다. 부탁하지 않은 일이고 사실도 아니다.
 * 표만 부탁한 턴의 답에서 그 문장만 뺀다. 남는 글이 없으면 그대로 둔다.
 */
export const withoutAlarmTalk = (text, message) => {
  const raw = String(text || "");
  const parts = (line) => line.split(/(?<=\.)\s+/);
  const denies = (one) => has(one, ALARM) && has(one, DENIES);
  if (!asksTableOnly(message) || !raw.split("\n").flatMap(parts).some(denies)) return raw;
  const kept = raw
    .split("\n")
    // 표와 목록 줄은 두고, 이어지는 「위 날짜를 보고 직접 등록해 주세요」도 함께 뺀다.
    .map((line) => (/^\s*(?:[|\-*]|\d)/.test(line) ? line : parts(line).filter((one) => !denies(one) && !has(one, FOLLOWS)).join(" ")))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return kept || raw;
};
