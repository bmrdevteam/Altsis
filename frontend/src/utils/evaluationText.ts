import { normalizeFileCellValue } from "editor/functions/fileCell";

/** 평가 값을 글로만 보여 줄 곳에서 쓰는 값. 파일 칸은 파일 이름만 남긴다. */
export const evaluationText = (value: unknown): string =>
  Array.isArray(value)
    ? normalizeFileCellValue(value).map((item) => item.originalName).join(", ")
    : String(value ?? "");
