/**
 * 대화 기록의 카드 결과 줄(#1238). 화면 historyWindow.ts가 앞 답 뒤에 붙이는 "[확인 카드: 사용자가 눌러 반영함]"을
 * 모델이 따라 써서, 누르지 않은 카드를 사용자가 눌렀다고 답했다. 이 줄은 화면 표시라 답에 나오면 늘 뺀다.
 * 카드를 누르기 전에 끝난 일처럼 말한 문장은 동사 목록으로 고치지 않고 턴 결과 상태와 대조한다(agent/outcomeCheck.js, 계획 2단계).
 */

import { ASK_TAG_HEAD, TAG_HEAD } from "../core/historyTags.js";

// "[확인 카드: 사용자가 눌러 반영함]"과 머리만 흉내 낸 "[확인 카드]" 둘 다.
export { ASK_TAG_HEAD, TAG_HEAD };
/** 사용자가 눌러 저장된 카드의 줄(화면 historyWindow.ts cardOutcomeLine과 같은 글). */
export const TAG_SAVED = `${TAG_HEAD}: 사용자가 눌러 반영함]`;

/**
 * 되묻기·계획 카드가 보인 보기를 기록에 남기는 줄의 머리(화면 alterUi/askCard.ts askHistoryLine이 앞 답 끝에 붙인다).
 * 모델이 이 줄도 따라 써서 답 끝에 「[보인 보기] 진행」이 그대로 보였다(#2728). 기록용 표시라 답에 나오면 그 줄의 표시부터 끝까지 뺀다.
 */
const dropAskTags = (text) =>
  text.includes(ASK_TAG_HEAD) ? text.split("\n").map((line) => (line.includes(ASK_TAG_HEAD) ? line.slice(0, line.indexOf(ASK_TAG_HEAD)).trimEnd() : line)).join("\n") : text;

/** 답 속 카드 결과 줄과 보인 보기 줄을 뺀다. 줄 하나가 그 표시뿐이면 줄째 지운다. */
export const dropCardTags = (text) => {
  let out = dropAskTags(String(text || ""));
  for (let at = out.indexOf(TAG_HEAD); at >= 0; at = out.indexOf(TAG_HEAD, at)) {
    const end = out.indexOf("]", at);
    if (end < 0) break;
    out = `${out.slice(0, at)}${out.slice(end + 1).replace(/^[ \t]+/, "")}`;
  }
  return out.replace(/\n{3,}/g, "\n\n").trim();
};
