/**
 * 「준비 일정표 만들어 줘」는 표가 든 문서를 달라는 말이지 알림이나 캘린더 일정을 저장하라는 말이 아니다. No domain imports.
 * 지난 측정 28번 가운데 12번은 부탁하지 않은 리마인더 넷을 함께 만들려 했고, 3번은 문서도 없었다(chain1 ch-12d 3턴).
 */
const TABLES = "일정표|계획표|점검표|준비표|시간표|체크리스트".split("|");
const MAKE = "만들|짜 |짜줘|써 |써줘|정리".split("|");
/** 저장하거나 알려 달라는 말. 하나라도 있으면 막지 않는다. */
const SAVE = "알림|알려|리마인|캘린더|달력|등록|저장|일정에|일정으로|일정도|챙겨".split("|");
const has = (text, words) => words.some((word) => text.includes(word));

export const asksTableOnly = (message) => {
  const text = `${String(message || "")} `;
  return has(text, TABLES) && has(text, MAKE) && !has(text, SAVE);
};

/** 저장 도구(리마인더·일정)가 돌려보낼 결과. 부탁한 말이면 null. */
export const tableOnlyRefusal = (message) =>
  asksTableOnly(message)
    ? {
        error: "TABLE_ASKED",
        summary: "사용자는 표를 부탁했고 알림이나 캘린더 저장은 부탁하지 않았습니다. 이 도구를 다시 부르지 마세요. 표가 든 문서를 아직 쓰지 않았으면 write_document로 쓰고, 이미 썼으면 그대로 답을 마치세요. 알림이 도움이 될 것 같으면 답 끝에 한 문장으로 묻기만 합니다.",
        readOnly: true,
      }
    : null;
