import { checkMemoryContent } from "../../src/services/alterMemories.js";

// #2650: 「진단평가」·「학습 진단」·「상담 주간」 같은 학교 일정 말이 민감한 내용으로 거절됐고, 어느 말 때문인지 알려 주지 않았다.
const check = (content) => checkMemoryContent({ academyId: "a", content }, { findStudentNames: async () => [] });

test("학교 일정 말은 저장한다", async () => {
  for (const text of ["3월 진단평가 문항 출제를 맡고 있다", "학습 진단 결과를 매달 정리한다", "4월 셋째 주는 상담 주간이다", "생활지도부 회의는 화요일이다", "생활 지도부를 맡고 있다"]) {
    await expect(check(text)).resolves.toBeTruthy();
  }
});

test("상담·진단 내용은 그 말을 밝혀 거절한다", async () => {
  await expect(check("철수는 우울 진단을 받았다")).rejects.toThrow("「진단」이 들어간");
  await expect(check("그 학생 생활지도 부탁을 받았다")).rejects.toThrow("「생활지도」가 들어간");
  await expect(check("생활지도부 회의에서 징계를 정했다")).rejects.toThrow("「징계」가 들어간");
  await expect(check("어제 학부모 상담에서 들은 것")).rejects.toThrow("「상담」이 들어간");
});
