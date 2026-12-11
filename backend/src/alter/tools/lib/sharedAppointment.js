/**
 * 다른 사람과 잡은 약속인가. 상담·면담처럼 상대가 있는 개인 일정을 옮기거나 지우면 상대도 바뀐 시간을
 * 알아야 한다. 2026-12-11 하루 평가 6번: "학부모 상담 30분 늦춰 줘"에 카드만 만들고, 학부모에게 알릴지는
 * 말하지 않았다. 카드 문구(사용자에게 보임)가 아니라 모델에게만 가는 다음 할 일로 넘긴다(writeConfirm followUp).
 * 보내는 일은 하지 않는다. 초안을 써 줄지 묻게만 한다.
 */

const WITH_OTHERS = /상담|면담|면접|미팅|약속|방문|만남|모임|진료|예약|(학부모|어머님|아버님|선생님|님)\s*\)?/;

export const isSharedAppointment = (title = "") => WITH_OTHERS.test(String(title || ""));

/** 옮기거나(move) 지울(cancel) 때 모델에게 줄 다음 할 일. 상대가 없는 일정이면 "". */
export const notifyFollowUp = (title, kind = "move") => {
  if (!isSharedAppointment(title)) return "";
  const what = kind === "cancel" ? "취소된다는 것을" : "바뀐 시간을";
  return `「${String(title).slice(0, 60)}」은 상대가 있는 약속입니다. 답 끝에 상대에게 ${what} 알릴 짧은 문자 초안을 써 드릴지 한 줄로 물으세요. 직접 보내지 않습니다.`;
};
