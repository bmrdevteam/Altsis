/**
 * 앞 확인 카드를 고치라는 말이 아니라 하나를 더 만들라는 말인가(「하나 더」, 「10일에도 잡아 줘」).
 * 맞으면 앞 카드를 닫지 않는다. 놓쳐도 앞 카드가 남을 뿐이라 넓게 잡는다.
 * 「11번 것도 한 문장으로 줄여 줘」는 앞 카드를 고치는 말이다: 하나 더로 읽어 고치기 전 카드가 눌리는 채로 남았다(#3223 88·90묶음).
 */
export const ANOTHER_ONE_RE = /하나\s*더|한\s*(?:개|장|번)\s*더|또\s*(?:하나|만들|잡|추가)|따로\s*(?:하나|만들)|(?:에도|에게도|반도)\s|것도\s(?![^.!?\n]*(?:고쳐|고치|바꿔|바꾸|줄여|줄이|늘려|늘리|빼|수정|다듬|다시))|\banother\b|\bone more\b|\balso (?:make|add|create)\b/i;

/** @param {string} text 사용자의 이번 말 */
export const asksAnotherOne = (text) => ANOTHER_ONE_RE.test(String(text || ""));
