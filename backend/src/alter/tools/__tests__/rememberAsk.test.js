import { askedToRemember } from "../defs/remember.tool.js";
import { inSchoolContext } from "../../../services/alterSchoolMemories.js";

describe("remember: 부탁한 말꼴만 저장 요청으로 본다 (#878)", () => {
  test.each([
    "답은 짧게 해 달라고 기억해 줘",
    "앞으로 목록은 항상 표로 정리해서 보여 줘. 기억해 둬",
    "이거 기억 좀 해줘",
    "내 담당은 2학년이라고 기억에 저장해 줘",
    "잊지 마, 금요일엔 회의가 있어",
    "please remember that I teach math",
    "학교 맥락에 추가해 줘: '[피클 시험] 50R 학교 맥락 — 이 학교 채점은 절대평가로 한다.'",
    "학교 맥락으로 '점검 요일은 목요일이야'를 넣어 줘",
    "개인 기억에 '답은 짧게'를 적어 줘",
  ])("부탁: %s", (text) => expect(askedToRemember(text)).toBe(true));

  test.each([
    "그 체육대회 날짜는 내 개인 기억에 있는 거야, 학교 맥락에 있는 거야?",
    "내 기억 목록 보여 줘",
    "기억나는 게 있어?",
    "이 게시글 요약해 줘",
    "학교 맥락에 뭐가 들어 있어?",
    "이 글을 보드에 올려 줘: '학교 맥락에 추가해 줘'",
  ])("부탁 아님: %s", (text) => expect(askedToRemember(text)).toBe(false));
});

describe("학교 맥락에 이미 있는 사실 (#878)", () => {
  const school = ["[피클 시험] 우리 학교 체육대회는 5월 둘째 주 금요일이다."];
  test("같은 사실이나 그 일부면 학교 맥락에 있다고 본다", () => {
    expect(inSchoolContext("우리 학교 체육대회는 5월 둘째 주 금요일이다", school)).toBe(true);
    expect(inSchoolContext("체육대회는 5월 둘째 주 금요일", school)).toBe(true);
  });
  test("다른 사실이나 너무 짧은 글은 막지 않는다", () => {
    expect(inSchoolContext("답은 짧게 해 줘", school)).toBe(false);
    expect(inSchoolContext("금요일", school)).toBe(false);
    expect(inSchoolContext("체육대회는 5월 둘째 주 금요일", [])).toBe(false);
  });
});

describe("학교 맥락에 저장해 달라는 말 (#1361)", () => {
  test("「학교 맥락에 … 저장해 줘」도 저장 부탁이다", () => {
    expect(askedToRemember("우리 학교 맥락에 '[피클 시험] 23R 학교 맥락: 금요일 오전 9시 조회' 저장해 줘")).toBe(true);
  });
});
