import { givenReviewSentences } from "../../src/services/aiSkills.js";

// #821: 문서 점검에 따옴표로 준 문장을 "이 문서에 포함되어 있지 않아 평가하지 않았습니다"로 넘겼다.
describe("문서 점검에 교사가 준 문장", () => {
  test("문서에 없는 따옴표 문장을 점검 대상으로 고른다", () => {
    expect(givenReviewSentences("[Muse 시험] 문장 '수업에 적극적으로 참여함'도 봐 줘", "성명: 홍길동")).toEqual(["수업에 적극적으로 참여함"]);
  });
  test("문서에 이미 있는 문장과 띄어쓰기 없는 이름은 뺀다", () => {
    expect(givenReviewSentences("'수업에 적극적으로 참여함' 고쳐 줘", "세특: 수업에 적극적으로 참여함.")).toEqual([]);
    expect(givenReviewSentences("「2학년과학」 문서 점검", "")).toEqual([]);
  });
});
