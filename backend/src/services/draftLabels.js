/**
 * 학생마다 쓴 초안에서 모델이 적은 항목 라벨을 실제 항목에 맞춘다. No DB.
 * 라벨의 「및」을 한자로 쓴 줄을 못 알아봐, 그 줄이 앞 학생의 글 끝에 학번과 구분자째 붙었다(2026-12-30 피클 105묶음).
 */
const SURE = 4;

/** 띄어쓰기·꾸밈 글자를 빼고 견준다(「세부능력 및 특기사항」 = 「세부 능력 및 특기 사항」). */
export const squashLabel = (text) =>
  String(text || "")
    .replace(/[\s*_`"'「」『』[\]()<>:：]/g, "")
    .toLowerCase();

const oneOff = (a, b) => a.length === b.length && a.length >= SURE && [...a].filter((letter, at) => letter !== b[at]).length === 1;

/** 같은 라벨, 없으면 한 글자만 다른 하나뿐인 라벨. 둘 이상이 비슷하면 어느 것인지 알 수 없어 맞추지 않는다. */
export const labelLike = (said, labels) => {
  const key = squashLabel(said);
  const all = [...labels];
  const near = all.filter((label) => oneOff(squashLabel(label), key));
  return all.find((label) => squashLabel(label) === key) || (near.length === 1 ? near[0] : "");
};
