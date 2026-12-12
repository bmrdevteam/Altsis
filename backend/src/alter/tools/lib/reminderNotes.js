/**
 * 리마인더 카드가 사용자 말과 다른 점을 밝히는 문구.
 *
 * #719: "금요일까지 '감독 시간표 확인' 할 일을 추가해 줘"가 아무 말 없이 오전 9시 리마인더가 되었다.
 * Altsis에는 사용자가 적어 넣는 할 일 목록이 없다. 보드의 「할 일」은 양식·결재·채점에서 저절로 모인다.
 * 그래서 리마인더가 맞는 자리지만, 할 일 목록에 생긴 줄로 믿지 않게 어디에 생기는지 카드에서 말한다.
 * 마감일만 말했으면 알림 시각은 도구가 정한 것이니 그 사실도 말한다.
 */

const TODO_RE = /할\s*일|투\s*두|to-?do/i;
const CLOCK_RE = /\d{1,2}\s*:\s*\d{2}|\d{1,2}\s*시|오전|오후|아침|점심|저녁|밤|새벽|정오|자정|분\s*(전|후|뒤)|시간\s*(전|후|뒤)|지금|곧/;

const turnText = (ctx = {}) => String(ctx.userMessage ?? ctx.message ?? "");

/** 사용자가 할 일이라고 불렀는가 */
export const asksTodo = (ctx) => TODO_RE.test(turnText(ctx));

/** 사용자가 알림 시각을 말하지 않았는가(말이 없으면 판단하지 않는다) */
export const timeNotGiven = (ctx) => {
  const text = turnText(ctx);
  return !!text.trim() && !CLOCK_RE.test(text);
};

/**
 * 카드와 결과에 붙일 문장. 없으면 "".
 * @param {object} ctx 도구 문맥(사용자 말)
 * @param {string} time 알림 시각 HH:mm
 */
export const reminderNotes = (ctx, time) => {
  const notes = [];
  if (asksTodo(ctx)) {
    notes.push(
      "Altsis에는 따로 적는 할 일 목록이 없어 리마인더로 넣습니다. 캘린더의 리마인더 목록과 알림 화면에서 보고 완료 표시할 수 있습니다(보드 「할 일」은 양식·결재·채점에서 저절로 모이는 목록입니다)."
    );
  }
  if (timeNotGiven(ctx)) {
    notes.push(`알림 시각을 말하지 않아 따로 정했습니다(${time}). 다른 시각이 좋으면 알려 주세요.`);
  }
  return notes.length ? ` ${notes.join(" ")}` : "";
};
