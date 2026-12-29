/**
 * 평가 파일 칸의 값과 저장 위치.
 * 파일은 `{academyId}/evaluation/{학생}/...`에 둔다. 평가는 같은 학생의 같은 교과목 수강끼리 함께 쓰므로
 * (services/evaluationSiblings.js) 수강이 아니라 학생을 폴더로 삼는다. 폴더에 학생이 있어서, 다른 학생의 파일을
 * 평가 값에 끼워 넣어 여는 길이 막힌다.
 */
import { isAcademyFileKey } from "../utils/academyFileKey.js";

export const EVALUATION_FILE_MAX = 10;

export const evaluationFileFolder = (student) => `evaluation/${student}`;

export const isEvaluationFileKey = (academyId, student, key) =>
  isAcademyFileKey(academyId, evaluationFileFolder(student), key);

/** 평가 값에 이 파일이 있는지 */
export const evaluationHasFile = (evaluation, label, key) =>
  Array.isArray(evaluation?.[label]) && evaluation[label].some((item) => item?.key === key);

/**
 * 화면이 보낸 파일 칸 값을 저장할 모양으로. 이 학생의 평가 파일이 아닌 것이 있거나 너무 많으면 null.
 * @param {*} value
 * @param {{ academyId: string, student: * }} owner
 * @returns {{ originalName: string, key: string, mimeType: string, size: number }[] | null}
 */
export const cleanEvaluationFiles = (value, { academyId, student }) => {
  if (value === null || value === "") return [];
  if (!Array.isArray(value) || value.length > EVALUATION_FILE_MAX) return null;
  if (!value.every((item) => isEvaluationFileKey(academyId, student, item?.key))) return null;
  return value.map(({ originalName, key, mimeType, size }) => ({
    originalName: String(originalName || "").slice(0, 255),
    key,
    mimeType: String(mimeType || ""),
    size: Number(size) || 0,
  }));
};
