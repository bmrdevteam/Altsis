/**
 * 앞에서 정한 「한 집에 5권」 같은 기준을 다른 읽는 이에게 옮길 때 지키게 한다.
 * 이번 말의 「한 집에 10권까지 → 5권으로 확정」도 회의록에서 「1인당 5권」이 되었다(같은 날 full3).
 * 학부모 안내의 「한 집당 5권」이 1~2학년용 글에서 세 번 다 「한 사람이 5권까지」로 바뀌었다(2026-12-28 ch-08d).
 */
import { contractFor } from "../../core/docContracts.js";
import { asksForText } from "./givenNotes.js";

const LIMIT = /(?:한|1)\s*(?:집|가정|가구|사람|명|반|모둠|팀|조)(?:당|마다|에서|에|이)?\s*[^\s\d|.,]{0,6}\s*\d[\d,]*\s*(?:권|개|장|명|분|점|회|번|원|가지)/g;
const MOST = 4;
const CHANGED_TO = "→";
const CHANGED_NEAR = 6;
/** 「한 집에 10권까지 → 5권으로 확정」의 10권은 버린 값이다. 그 수를 「정해진 기준」이라고 알려 주었다(2026-12-29 ch-08d). 옛 값이라고 밝힌다. */
const kept = (found, text, at) => (text.slice(at + found.length, at + found.length + CHANGED_NEAR).includes(CHANGED_TO) ? `${found}(이 수는 뒤에 바뀐 옛 값)` : found);

/** @param {{ message: string, sources: string[] }} turn sources: 앞 문서와 사용자가 앞서 한 말 */
export const perWhomNote = ({ message, sources }) => {
  if (!asksForText(message) && !contractFor({ request: message })) return "";
  const found = [...new Set((sources || []).flatMap((one) => {
    const text = String(one || "").replace(/\*\*/g, "");
    return [...text.matchAll(LIMIT)].map((m) => kept(m[0], text, m.index));
  }).map((one) => one.replace(/\s+/g, " ").trim()))];
  return found.length
    ? `정해진 기준입니다: ${found.slice(0, MOST).map((one) => `「${one}」`).join(", ")}. 읽는 사람이 바뀌거나 쉬운 말로 풀어도 무엇마다의 수인지(한 집인지 한 사람인지)와 시각·날짜는 그대로 옮기세요. 수가 뒤에 바뀌었어도 무엇마다인지는 같습니다.`
    : "";
};
