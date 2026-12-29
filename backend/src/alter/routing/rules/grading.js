/** 채점 요청 말 판정(gradingTarget.js). 「다시·덮어」가 있으면 이미 채운 초안도 덮어쓴다. */
export const wantsRegrade = (text) => /(다시|덮어)/.test(String(text || ""));

const GRADE = "채점";
/** 채점에 쓸 자료를 가리키는 말. 「정답표와 서술형 채점 주의사항 정리해 줘」는 학생 답을 채점하라는 말이 아니다(2026-12-26 teacher 10차 tc-test-pair). */
const GRADING_AIDS = Object.freeze(["기준", "주의", "유의", "요소", "예시", "루브릭"]);

/** 「채점할 때 쓸 표를 만들어 줘」는 채점이 아니라 표를 부탁한 말이다(2026-12-29 chain ch-22d). */
const WHEN_GRADING = "할 때";

/** 학생 답을 채점해 달라는 말인가. */
export const asksToGrade = (text) =>
  String(text || "").split(GRADE).slice(1).some((after) => !GRADING_AIDS.some((word) => after.trimStart().startsWith(word)) && after.trimStart().indexOf(WHEN_GRADING) !== 0);
