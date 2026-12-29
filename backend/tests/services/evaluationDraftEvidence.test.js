import {
  admitsNoEvidence,
  describeSkippedStudents,
} from "../../src/services/aiSkills.js";

describe("세특 초안 근거 관문", () => {
  it("근거가 없다고 말하는 문장은 초안으로 치지 않는다", () => {
    expect(
      admitsNoEvidence(
        "현재 제공된 평가 자료만으로는 구체적인 성장 과정을 확인하기 어렵습니다."
      )
    ).toBe(true);
    expect(admitsNoEvidence("수행평가 기록이 없어 판단하기 어렵습니다.")).toBe(
      true
    );
    expect(admitsNoEvidence("관련 정보가 부족하여 서술을 생략합니다.")).toBe(
      true
    );
  });

  it("근거를 들어 쓴 문장은 그대로 둔다", () => {
    expect(
      admitsNoEvidence("실험 결과를 근거로 들어 변인 통제의 중요성을 설명함.")
    ).toBe(false);
    expect(admitsNoEvidence("자료를 꼼꼼히 정리해 모둠에 발표함.")).toBe(false);
  });

  it("건너뛴 학생을 이름과 참고 칸으로 알린다", () => {
    expect(
      describeSkippedStudents(
        [{ studentName: "홍길동03" }, { studentName: "홍길동06" }],
        ["수행평가"]
      )
    ).toBe(
      "홍길동03, 홍길동06 학생은 참고할 기록(수행평가)이 비어 있거나 근거가 모자라 초안을 쓰지 않고 비워 두었습니다."
    );
    expect(describeSkippedStudents([])).toBe("");
  });

  it("여섯 명이 넘으면 다섯 명만 이름으로 쓴다", () => {
    const rows = Array.from({ length: 7 }, (_, i) => ({
      studentName: `학생${i + 1}`,
    }));
    expect(describeSkippedStudents(rows, [])).toBe(
      "학생1, 학생2, 학생3, 학생4, 학생5 외 2명 학생은 참고할 기록이 비어 있거나 근거가 모자라 초안을 쓰지 않고 비워 두었습니다."
    );
  });
});
