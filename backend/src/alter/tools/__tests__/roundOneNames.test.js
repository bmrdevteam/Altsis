import { titlePattern } from "../lib/settingsCatalog.js";
import { boardWorkFamilies } from "../../routing/rules/intent.js";

describe("줄여 부른 이름 찾기(2026-12-12 햇살중 측정: '광합성 퀴즈'가 「광합성 단원 확인 퀴즈」를 못 찾음)", () => {
  const re = titlePattern("광합성 퀴즈");
  test("낱말이 모두 들어 있으면 맞는다", () => {
    expect(re.test("광합성 단원 확인 퀴즈")).toBe(true);
    expect(re.test("광합성 단원 확인 퀴즈 (복사)")).toBe(true);
    expect(re.test("퀴즈: 광합성")).toBe(true);
  });
  test("낱말 하나라도 없으면 아니다", () => {
    expect(re.test("광합성 실험 보고서")).toBe(false);
  });
  test("한 낱말은 예전처럼 띄어쓰기 무시", () => {
    expect(titlePattern("성경통독").test("성경 통독 2반")).toBe(true);
    expect(titlePattern("성경 통독").test("성경통독 2반")).toBe(true);
  });
});

describe("글 읽음을 묻는 말은 보드 갈래", () => {
  test("내가 쓴 글 중에 안 읽은 거", () => {
    expect(boardWorkFamilies({ message: "내가 쓴 글 중에 학생들이 안 읽은 거 있어?" })).toContain("board");
    expect(boardWorkFamilies({ message: "공지 조회수 알려 줘" })).toContain("board");
  });
});
