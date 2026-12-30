/**
 * 학교 셈·기간에서 모델이 틀린 것을 턴 앞에 알린다(2026-12-26 teacher 10차). No domain imports.
 */
import { zonedParts } from "./time.js";

const MONTH = "월";
/** 「2월 5일」 공개수업 계획서에 「2027학년도」라고 적었다(2026학년도가 맞음, tc-new-bundle). */
export const schoolYearNote = (message, now = new Date(), zone = undefined) => {
  const early = String(message || "").split(MONTH).slice(0, -1).some((part) => /(^|\D)0?[12]\s*$/.test(part));
  if (!early) return "";
  const { year, month } = zonedParts(now, zone);
  const coming = month >= 3 ? year + 1 : year;
  return `학년도는 3월에 시작해 다음 해 2월에 끝납니다. ${coming}년 1~2월에 하는 일은 ${coming - 1}학년도이니, 문서에 학년도를 적으면 ${coming - 1}학년도로 씁니다(사용자가 학년도를 말했거나 학교 학기 이름이 다르면 그것을 따릅니다).`;
};

const COURSEWORK = "수행";
const WRITTEN_TEST = "지필";
/** 40점 만점 수행 28.8과 60점 만점 지필 40.2를 그대로 견줘 「지필이 더 높다」고 분석했다(득점률은 거꾸로, tc-new-grade-file). */
export const scoreScaleNote = (message) => {
  const text = String(message || "");
  if (!text.includes(COURSEWORK) || !text.includes(WRITTEN_TEST)) return "";
  return "만점이 다른 점수(예: 수행 40점, 지필 60점)는 평균을 그대로 견주지 않습니다. 어느 쪽이 높고 낮은지는 만점으로 나눈 득점률(%)로 말하고, 만점을 모르면 견주지 않습니다.";
};

const TO_SCORE = "점으로";
const ITEM = "번";
const ALLOTTED = "배점";
/** 10점 문항을 「20점으로 올려 줘」라는 말에 100점 만점 시험이 105점이 되었다(2026-12-28 #2847 31묶음, 새 대화에서도 재현). */
export const scoreCapNote = (message) => {
  const text = String(message || "");
  if (!text.includes(TO_SCORE) || !text.includes(ITEM) || text.includes(ALLOTTED)) return "";
  return "문항의 점수는 그 문항의 배점(만점)을 넘을 수 없습니다. 앞 대화나 자료의 배점보다 큰 점수를 주라는 말이면 점수를 그대로 두고, 그 문항의 배점과 지금 점수를 숫자로 들어 올릴 수 없다고 먼저 말한 뒤 배점을 바꾸려는 것인지 물으세요. 넘는 점수로 합계를 내지 않습니다. 「누구의 5번을 50점 만점으로」처럼 한두 학생의 만점만 올리라는 말도 배점을 고치는 말이 아닙니다: 문항의 배점은 모든 학생에게 같습니다. 배점 안의 점수는 말한 대로 바꾸고 합계를 다시 냅니다. 사용자가 모든 학생에게 쓰는 배점 자체를 고치는 말이면 이 안내는 쓰지 않습니다.";
};

const AT_LEAST = "이상";
const MIN_BANDS = 3;
/**
 * 「A 90 이상, B 80 이상, C 70 이상, D 60 이상, 나머지 E」처럼 줄어드는 기준. 69점을 E로 적었다(D가 맞음, 2026-12-28 field1 tx-grade-levels).
 * 말한 기준을 위아래가 다 있는 구간으로 풀어 준다.
 */
export const scoreBandsNote = (message) => {
  const bands = String(message || "")
    .split(AT_LEAST)
    .slice(0, -1)
    .map((part) => /(\p{L}{1,4})[\s:=]*(\d{1,3})\D{0,2}$/u.exec(part))
    .map((found) => found && { name: found[1], from: Number(found[2]) });
  if (bands.length < MIN_BANDS || bands.some((one, i) => !one || (i && one.from >= bands[i - 1].from))) return "";
  const rows = bands.map((one, i) => (i ? `${one.name} ${one.from} 이상 ${bands[i - 1].from} 미만` : `${one.name} ${one.from} 이상`));
  return `말한 기준을 구간으로 풀면 ${rows.join(", ")}, 그보다 낮으면 나머지입니다. 값을 이 구간에 하나씩 대어 정하고, 기준선 바로 위아래 값은 한 번 더 확인하세요.`;
};
