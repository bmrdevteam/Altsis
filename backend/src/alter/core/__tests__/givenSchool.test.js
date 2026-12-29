import { givenSchool, underGivenSchool } from "../givenSchool.js";

const OWN = "시험용 햇살중학교";
const BODY = "대출은 한 사람에 세 권까지입니다. ".repeat(12);

describe("다른 학교의 초안", () => {
  test("제목 줄이나 서명에 적힌 학교를 따른다", () => {
    expect(givenSchool(`이 초안을 고쳐 줘\n2027학년도 푸른솔고등학교 도서관 이용 안내문\n${BODY}`, OWN)).toBe("푸른솔고등학교");
    expect(givenSchool(`${BODY}\n서명은 푸른솔고등학교장`, OWN)).toBe("푸른솔고등학교");
    expect(underGivenSchool("발신: 시험용 햇살중학교장\n햇살중학교", OWN, "푸른솔고등학교")).toBe("발신: 푸른솔고등학교장\n푸른솔고등학교");
  });
  test("한 줄로 부탁한 말의 학교, 이 학교가 함께 나오는 글, 본문에만 나온 학교는 따르지 않는다", () => {
    expect(givenSchool("푸른솔고등학교 입학 설명회 안내문 써 줘", OWN)).toBe("");
    expect(givenSchool(`햇살중학교와 푸른솔고등학교 교류 계획서\n${BODY}`, OWN)).toBe("");
    expect(givenSchool(`${BODY}\n장소는 푸른솔고등학교 운동장`, OWN)).toBe("");
  });
});
