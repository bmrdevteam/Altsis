/** 부탁에 셈하는 법이나 앞뒤 맞추기가 걸린 턴에만 붙는 짧은 안내. No domain imports. */
const CHAR_COUNT = "글자수";
const RUBRIC = "루브릭";
const CRITERIA = "채점기준";

/** 글자 수를 세어 달라는 말(#2980: 목록 번호와 줄바꿈까지 세어 133자를 142자라 함). */
export const charCountNote = (message) =>
  String(message || "").replace(/\s+/g, "").includes(CHAR_COUNT)
    ? "글자 수는 읽는 글만 셉니다. 목록 번호·글머리표·꾸밈 부호·줄바꿈은 빼고 셈하는 도구로 세어, 공백을 넣은 수와 뺀 수를 말하세요. 고쳐 쓴 뒤에는 마지막 글로 다시 셉니다."
    : "";

/** 채점 기준을 쓰거나 고치는 말(#2981: 표는 5점, 아래 유의는 0점). */
export const rubricNote = (message) => {
  const flat = String(message || "").replace(/\s+/g, "");
  return flat.includes(CRITERIA) || flat.includes(RUBRIC)
    ? "채점 기준은 같은 답안에 점수가 하나만 나오게 씁니다. 한 경우는 한 단계에만 적고, 표 아래 유의 사항이 표의 단계와 다른 점수를 말하지 않는지 견준 뒤 내세요."
    : "";
};
