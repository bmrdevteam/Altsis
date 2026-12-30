import { isCourseEvaluationDraft } from "../../routing/rules/intent.js";
import { lockedChipRefusal } from "../chipScope.js";

// 2026-12-30 피클 105묶음: 「문서」 칩에서 평가 계획을 써 달라는 말을 「단원 평가 60%」 때문에 평가 글 초안으로 보고 거절했다.
describe("문서 칩: 평가 계획은 문서다", () => {
  test.each([
    "2학년 과학 2학기 교과 평가 계획 써 줘. 영역은 수행평가(생태계 관찰 보고서) 40%, 단원 평가 60%로 해 줘.",
    "단원 평가 60%, 관찰 보고서 40%로 평가 계획 작성해 줘",
  ])("%s", async (message) => {
    expect(await lockedChipRefusal({ skillId: "document-draft", message })).toBeNull();
  });

  test("학생 평가 글은 여전히 평가 초안이다", () => {
    expect(isCourseEvaluationDraft("멘토평가 초안 써 줘")).toBe(true);
    expect(isCourseEvaluationDraft("평가 계획에 맞춰 세특 초안 써 줘")).toBe(true);
  });
});

test("문서 칩으로 부탁한 형성평가 문항은 평가 글이 아니라 문서다", async () => {
  for (const message of ["중1 과학 '지구의 자전' 형성평가 5문항을 정답과 해설까지 넣어 써 줘.", "단원평가 문제지 초안 써 줘"]) expect(await lockedChipRefusal({ skillId: "document-draft", message })).toBeNull();
  expect((await lockedChipRefusal({ skillId: "document-draft", message: "세특 초안 써 줘" })).blocked).toBe("evaluation-draft");
});
