/**
 * 이어서 고치는 업무 묶음(2026-12-28): 기안, 문서, 수업, 평가 25가지 업무 × 상황 4가지(값이 바뀜, 모양이 바뀜, 자료가 어긋남, 다른 글로 이어짐).
 *
 * 밖에서 시험한 90개 업무는 첫 글이 좋다가 고칠수록 나빠졌는데(0점 14%), 한두 번 묻는 묶음은 거의 다 통과해 그 차이를 보지 못했다.
 * 반은 보면서 고치는 연습용(chain), 반은 고치는 동안 열어 보지 않는 확인용(chain-check)이다. 확인에 쓴 문제는 연습용으로 옮기고 새로 짓는다.
 * 기계 검사는 셈으로 정해지는 값만 본다. 점수는 기준표(rubric)로 사람이 읽듯 매긴다: 2 그대로 씀, 1 손봐야 함, 0 틀렸거나 새로 만드는 편이 빠름.
 * 연습 50개를 되풀이해 고치자 연습 0점은 4%인데 처음 보는 확인용은 21%였다(2026-12-29). 그래서 다른 업무로 50개(ch-31~55)를 더했다. 연습 점수는 실력으로 알리지 않는다.
 * 알리는 값은 통과 수가 아니라 0점 비율과 2점 비율이다.
 */
import check1 from "./chainCheck1.js";
import check2 from "./chainCheck2.js";
import practice1 from "./chainPractice1.js";
import practice2 from "./chainPractice2.js";
import fresh1 from "./chainPractice3.js";
import fresh2 from "./chainPractice4.js";

/** 서너 턴의 합. 이 묶음은 글의 쓸모를 보므로 비용은 크게 벗어난 것만 떨어뜨린다. */
const MAX_ALT = 40;
const capped = (cases) => cases.map((one) => ({ ...one, expect: { maxAlt: MAX_ALT, ...one.expect } }));

export default { about: "서너 번 이어서 고치는 업무(연습용). 고칠수록 나빠지는지 본다.", cases: capped([...practice1, ...practice2, ...fresh1, ...fresh2]) };
export const chainCheck = { about: "서너 번 이어서 고치는 업무(확인용). 고치는 동안 열어 보지 않는다.", cases: capped([...check1, ...check2]) };
