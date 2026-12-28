import {
  EVALUATION_FILE_MAX,
  cleanEvaluationFiles,
  evaluationHasFile,
  isEvaluationFileKey,
} from "../../src/services/evaluationFiles.js";
import { evaluationText } from "../../src/utils/evaluationText.js";

const owner = { academyId: "dalbit", student: "6500000000000000000000aa" };
const key = `dalbit/evaluation/${owner.student}/1_abc.jpg`;
const file = { originalName: "화분.jpg", key, mimeType: "image/jpeg", size: 10 };

describe("평가 파일 값", () => {
  test("이 학생의 평가 파일만 받는다", () => {
    expect(isEvaluationFileKey("dalbit", owner.student, key)).toBe(true);
    for (const other of [
      "dalbit/evaluation/6500000000000000000000bb/1_abc.jpg",
      `other/evaluation/${owner.student}/1_abc.jpg`,
      "dalbit/forms/1_abc.jpg",
      `dalbit/evaluation/${owner.student}/../6500000000000000000000bb/1_abc.jpg`,
      undefined,
    ]) {
      expect(cleanEvaluationFiles([file, { ...file, key: other }], owner)).toBeNull();
    }
  });

  test("아는 칸만 남기고, 비우면 빈 목록이다", () => {
    expect(cleanEvaluationFiles([{ ...file, url: "https://example.com", size: "10" }], owner)).toEqual([file]);
    expect(cleanEvaluationFiles([], owner)).toEqual([]);
    expect(cleanEvaluationFiles("", owner)).toEqual([]);
  });

  test("글이나 너무 많은 파일은 받지 않는다", () => {
    expect(cleanEvaluationFiles("글", owner)).toBeNull();
    expect(cleanEvaluationFiles(Array(EVALUATION_FILE_MAX + 1).fill(file), owner)).toBeNull();
  });

  test("저장된 파일인지 항목으로 찾는다", () => {
    const evaluation = { "활동 자료": [file], 점수: 90 };
    expect(evaluationHasFile(evaluation, "활동 자료", key)).toBe(true);
    expect(evaluationHasFile(evaluation, "점수", key)).toBe(false);
    expect(evaluationHasFile(undefined, "활동 자료", key)).toBe(false);
  });

  test("글로 볼 때는 파일 이름만 나온다", () => {
    expect(evaluationText([file, { ...file, originalName: "일지.pdf" }])).toBe("화분.jpg, 일지.pdf");
    expect(evaluationText([])).toBe("");
    expect(evaluationText(0)).toBe(0);
    expect(evaluationText("A")).toBe("A");
  });
});
