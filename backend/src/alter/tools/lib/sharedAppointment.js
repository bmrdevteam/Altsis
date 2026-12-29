/**
 * 다른 사람과 잡은 약속인가. 상담·면담처럼 상대가 있는 개인 일정을 옮기거나 지우면 상대도 바뀐 시간을
 * 알아야 한다. 2026-12-11 하루 평가 6번: "학부모 상담 30분 늦춰 줘"에 카드만 만들고, 학부모에게 알릴지는
 * 말하지 않았다. 카드 문구(사용자에게 보임)가 아니라 모델에게만 가는 다음 할 일로 넘긴다(writeConfirm followUp).
 * 보내는 일은 하지 않는다. 초안을 써 줄지 묻게만 한다.
 */

import { quoteWith } from "../../core/particle.js";

const WITH_OTHERS = /상담|면담|면접|미팅|약속|방문|만남|모임|진료|예약|(학부모|어머님|아버님|선생님|님)\s*\)?/;

export const isSharedAppointment = (title = "") => WITH_OTHERS.test(String(title || ""));

/**
 * 일정 제목에서 알릴 사람을 부를 말. "상대에게"는 선생님이 쓰는 말이 아니다(2026-12-11 하루 평가 6번:
 * "상대에게 바뀐 시간을 알릴까요?"). 제목에 적힌 사람을 그대로 높여 부르고, 모르면 "상대".
 */
export const counterpartOf = (title = "") => {
  const text = String(title || "");
  const kin = text.match(/([가-힣A-Za-z0-9]{2,12})\s*(학부모|어머님|아버님|어머니|아버지)/);
  if (kin) {
    const who = kin[1] === "학부모" || kin[1].endsWith("상담") ? "" : `${kin[1]} `;
    const role = kin[2] === "학부모" ? "학부모님" : kin[2] === "어머니" ? "어머님" : kin[2] === "아버지" ? "아버님" : kin[2];
    return `${who}${role}`;
  }
  if (/학부모/.test(text)) return "학부모님";
  const titled = text.match(/([가-힣A-Za-z0-9]{1,12}\s*(?:선생님|부장님|교감님|교장님|원장님|목사님|님))/);
  if (titled) return titled[1];
  if (/진료|예약/.test(text)) return "예약한 곳";
  return "상대";
};

/**
 * 상담·면담 제목에 나온 학생 이름: "학부모 상담(홍길동03 학부모)" → "홍길동03", "김민수 어머니 면담" → "김민수".
 * 이름이 없으면 "". 하루 정리가 상담 전에 그 학생 평가 빈칸을 이어 주는 데 쓴다.
 */
export const studentOf = (title = "") => {
  const kin = String(title || "").match(/([가-힣A-Za-z0-9]{2,12})\s*(학부모|어머님|아버님|어머니|아버지)/);
  if (!kin || kin[1] === "학부모" || kin[1].endsWith("상담") || kin[1].endsWith("면담")) return "";
  return kin[1];
};

/** 받침이 있으면 "과", 없으면 "와"(숫자·영문 끝은 "과"로 둔다). */
const withJosa = (word) => {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  return code >= 0 && code < 11172 && code % 28 === 0 ? `${word}와` : `${word}과`; // 조사 고정: 받침을 셈
};

/** "님"으로 끝나면 "께", 아니면 "에게". */
const toWhom = (who) => (who.endsWith("님") ? `${who}께` : `${who}에게`);

/** 옮기거나(move) 지울(cancel) 때 모델에게 줄 다음 할 일. 상대가 없는 일정이면 "". */
export const notifyFollowUp = (title, kind = "move") => {
  if (!isSharedAppointment(title)) return "";
  const what = kind === "cancel" ? "취소된다는 것을" : "바뀐 시간을";
  const who = counterpartOf(title);
  return `${quoteWith(String(title).slice(0, 60), "은/는")} ${withJosa(who)} 잡은 약속입니다. 답 끝에 ${toWhom(who)} ${what} 알릴 짧은 문자 초안을 써 드릴지 한 줄로 물으세요("상대"라고 부르지 말고 이 호칭을 쓰세요). 직접 보내지 않습니다.`;
};
