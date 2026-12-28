/** 파일 칸의 값(올린 파일 목록)인지 */
const isFileList = (value) =>
  Array.isArray(value) &&
  value.length > 0 &&
  value.every((item) => item && typeof item === "object" && typeof item.key === "string");

/**
 * 평가 값을 글로 보여 줄 곳(출력 문서, 통합 검색, Alter)에서 쓰는 값.
 * 파일 칸은 파일 이름만 남긴다. 저장 위치(key)는 여는 길에서만 쓰고 밖으로 내지 않는다.
 * @param {*} value
 * @returns {*} 파일 칸이 아니면 그대로
 */
export const evaluationText = (value) => {
  if (Array.isArray(value) && value.length === 0) return "";
  return isFileList(value)
    ? value.map((item) => String(item.originalName || "")).filter(Boolean).join(", ")
    : value;
};
