/**
 * 대화 기록의 카드 결과 줄(#1238). 화면 historyWindow.ts가 앞 답 뒤에 붙이는 "[확인 카드: 사용자가 눌러 반영함]"을
 * 모델이 따라 써서, 누르지 않은 카드를 사용자가 눌렀다고 답했다. 이 줄은 화면 표시라 답에 나오면 늘 뺀다.
 * 카드를 누르기 전에 끝난 일처럼 말한 문장은 동사 목록으로 고치지 않고 턴 결과 상태와 대조한다(agent/outcomeCheck.js, 계획 2단계).
 */

// "[확인 카드: 사용자가 눌러 반영함]"과 머리만 흉내 낸 "[확인 카드]" 둘 다.
export const TAG_HEAD = "[확인 카드";

/** 답 속 카드 결과 줄을 뺀다. 줄 하나가 그 표시뿐이면 줄째 지운다. */
export const dropCardTags = (text) => {
  let out = String(text || "");
  for (let at = out.indexOf(TAG_HEAD); at >= 0; at = out.indexOf(TAG_HEAD, at)) {
    const end = out.indexOf("]", at);
    if (end < 0) break;
    out = `${out.slice(0, at)}${out.slice(end + 1).replace(/^[ \t]+/, "")}`;
  }
  return out.replace(/\n{3,}/g, "\n\n").trim();
};
