import { pageRecordFirst } from "../lib/pageRecordGuard.js";

const ctx = (message, pageType = "syllabus", turnFacts = {}) => ({ userMessage: message, pageContext: { pageType }, turnFacts });

describe("강의계획서 화면의 칸 고치기는 문서가 아니다 (#732)", () => {
  test("주차 학습내용을 바꾸라는 말은 한 번 계획서 저장 도구로 돌려보낸다", () => {
    const facts = {};
    const first = pageRecordFirst(ctx("3주차 학습내용을 '융해와 응고 실험'으로 바꿔줘. 저장 전에 확인 카드로 보여줘", "syllabus", facts));
    expect(first.redo).toBe(true);
    expect(first.summary).toContain("save_syllabus_info");
    expect(pageRecordFirst(ctx("3주차 학습내용을 바꿔줘", "syllabus", facts))).toBeNull();
  });

  test("문서·출력물을 말하거나 다른 화면이면 막지 않는다", () => {
    expect(pageRecordFirst(ctx("점검 문서에서 3주차 학습내용 줄을 고쳐줘"))).toBeNull();
    expect(pageRecordFirst(ctx("계획서를 A4 한 장 배포용으로 바꿔줘"))).toBeNull();
    expect(pageRecordFirst(ctx("3주차 학습내용을 바꿔줘", "board"))).toBeNull();
    expect(pageRecordFirst(ctx("3주차 학습내용이 뭐야?"))).toBeNull();
  });
});
