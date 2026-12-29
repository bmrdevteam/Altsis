/**
 * manage_course 확인 카드의 공용 조각: 표 맨 윗줄 「수업」과, 다른 언어 화면에 싣는 값(정원·사람 수).
 * 한국어 글은 도구가 지금까지와 같은 글자로 만들고, 여기는 옆에 싣는 종류와 값만 만든다(core/say.js).
 */
import { sayValue, sayValueAs } from "../../core/say.js";

/** 확인 카드 표의 맨 윗줄: 어느 수업을 바꾸는지(수업 이름은 사용자 글 — 값 그대로, 이름표는 화면이 그 언어로 그린다). */
export const courseField = (syllabus) => ({ label: "수업", value: String(syllabus?.classTitle || "") });

/** 정원 값의 종류: 「N명」 또는 「제한 없음」(틀의 `이름Say` 자리에 넣는다). */
export const limitSay = (limit) => (Number(limit) > 0 ? { key: "say.value.people", params: { n: Number(limit) } } : "say.word.noLimit");

/** 「N명」 값. */
export const peopleValue = (n) => sayValue("say.value.people", { n });

/** 「N명 → M명」 값(글은 받은 그대로). */
export const peopleChange = (text, n, to) => sayValueAs(text, "say.value.peopleChange", { n, to });
