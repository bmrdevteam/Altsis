import { otherSchoolReader, otherSchoolReaderNote } from "../rules/forOtherSchool.js";
import { writesFromRecord } from "../rules/fromRecord.js";

describe("겪은 일의 기록으로 쓰는 글", () => {
  test("한 일을 꾸민 기록을 주고 글을 부탁한 말과, 그 기록으로 이어 쓰는 말", () => {
    const given = "읽기 자료 써 줘. 우리가 강낭콩을 키운 기록이야.\n5월 2일 싹이 남 · 5월 20일 꽃이 핌";
    expect(writesFromRecord(given)).toBe(true);
    expect(writesFromRecord("이걸로 활동지 만들어 줘", given)).toBe(true);
    expect(writesFromRecord("고마워", given)).toBe(false);
    expect(writesFromRecord("교사 회의에서 읽을 전달 글 써 줘", "흙 관리 연수 보고서 써 줘. 배운 건 산도 재기, 돌려짓기")).toBe(true);
  });
  test("지난 시간 기록, 기록 양식, 회의 기록은 아니다", () => {
    expect(writesFromRecord("다음 수업안 써 줘. 지난 시간 기록은 이래.\n- 두 모둠이 못 끝냄")).toBe(false);
    expect(writesFromRecord("연수 안내문 써 줘")).toBe(false);
    expect(writesFromRecord("독서 기록 양식 만들어 줘")).toBe(false);
    expect(writesFromRecord("우리가 나눈 회의를 적은 기록이야. 회의록 써 줘")).toBe(false);
  });
});

describe("다른 학교가 쓸 글", () => {
  test("줄여 부른 이름과 다 적은 이름을 읽는다", () => {
    expect(otherSchoolReader("옆 학교 푸른솔중이 부럽대. 그쪽에 줄 요령 써 줘")).toBe("푸른솔중");
    expect(otherSchoolReader("푸른솔고에서 해 본대. 그 학교용으로 바꿔 줘")).toBe("푸른솔고");
    expect(otherSchoolReader("푸른솔고등학교에서 해 본대. 그 학교용으로 바꿔 줘")).toBe("푸른솔고등학교");
    expect(otherSchoolReaderNote("푸른솔고에서 해 본대. 그 학교용으로 바꿔 줘")).toContain("「푸른솔고」로");
  });
  test("학교 이름이 아닌 말, 받을 학교를 가리키지 않은 말은 읽지 않는다", () => {
    expect(otherSchoolReader("그쪽 냉장고에 붙일 안내문 써 줘. 다 같이 참여하고 싶대")).toBe("");
    expect(otherSchoolReader("보안경은 옆 학교에서 빌려 올게. 고쳐 써 줘")).toBe("");
    expect(otherSchoolReader("푸른솔고에서 받은 글이야. 우리 것으로 바꿔 줘")).toBe("");
  });
});
