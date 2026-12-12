import { dropRepeatedParagraphs, keepAnswerFacts, missingFacts, normalizeDates } from "../answerFacts.js";

describe("답이 꼭 전해야 할 사실", () => {
  test("합계와 기준이 빠지면 답 끝에 붙인다(2026-12-11 7차: 학년별 인원 합계 159명과 기준 학기가 빠짐)", () => {
    const answer = "| 학년 | 학생 수 |\n|---|---|\n| 10학년 | 55 |\n| 11학년 | 50 |";
    const out = keepAnswerFacts(answer, ["합계 159명", "기준: 2026학년도 4쿼터"]);
    expect(out).toBe(`${answer}\n\n- 합계 159명\n- 기준: 2026학년도 4쿼터`);
  });

  test("답이 이미 말한 사실은 붙이지 않는다(쉼표·띄어쓰기 달라도)", () => {
    const answer = "현재 학기(2026학년도 4쿼터) 재학생은 모두 1,159 명입니다.";
    expect(keepAnswerFacts(answer, ["합계 1159명", "기준: 2026학년도 4쿼터"])).toBe(answer);
  });

  test("다른 숫자의 일부는 같은 숫자가 아니다", () => {
    expect(missingFacts("모두 1590명입니다.", ["합계 159명"])).toEqual(["합계 159명"]);
    expect(missingFacts("학생 15.9명", ["합계 159명"])).toEqual(["합계 159명"]);
  });

  test("단위가 다르면 말하지 않은 것으로 본다", () => {
    expect(missingFacts("2건이 남았습니다.", ["채점할 제출 2명"])).toEqual(["채점할 제출 2명"]);
  });

  test("숫자 없는 사실은 보지 않고, 하나만 빠지면 한 줄로 붙인다", () => {
    expect(missingFacts("답", ["기준은 현재 학기"])).toEqual([]);
    expect(keepAnswerFacts("남은 입력이 있습니다.", ["남은 입력: 교사 입력 123개, 학생 입력 39개"])).toBe(
      "남은 입력이 있습니다.\n\n남은 입력: 교사 입력 123개, 학생 입력 39개"
    );
  });

  test("단위 없는 사실은 숫자만 맞으면 말한 것으로 본다(8차: 표의 합계 159명 뒤에 '합계 159건'이 또 붙음)", () => {
    const answer = "| 학년 | 인원 |\n|---|---|\n| 10학년 | 55 |\n| **합계** | **159명** |\n\n기준은 2026학년도 4쿼터입니다.";
    expect(keepAnswerFacts(answer, ["합계 159", "기준: 2026학년도 4쿼터"])).toBe(answer);
  });

  test("쉼표로 이은 사실은 빠진 조각만 붙인다(8차: 학생 39개를 이미 말했는데 줄 전체를 되풀이)", () => {
    const answer = "반마다 교사 입력이 남았습니다. 학생 입력도 총 39개 남았습니다.";
    expect(missingFacts(answer, ["남은 입력: 교사 입력 123개, 학생 입력 39개"])).toEqual(["남은 입력: 교사 입력 123개"]);
  });

  test("마지막 되묻는 문단 앞에 넣는다(8차: 남은 입력 줄이 질문 뒤에 붙음)", () => {
    const answer = "반마다 남은 입력을 정리했습니다.\n\n입력 화면으로 안내해 드릴까요?";
    expect(keepAnswerFacts(answer, ["남은 입력: 교사 입력 123개"])).toBe(
      "반마다 남은 입력을 정리했습니다.\n\n남은 입력: 교사 입력 123개\n\n입력 화면으로 안내해 드릴까요?"
    );
  });

  test("빈 답과 사실 없음은 그대로", () => {
    expect(keepAnswerFacts("", ["합계 3명"])).toBe("");
    expect(keepAnswerFacts("답", undefined)).toBe("답");
  });
});

describe("같은 문단 되풀이 지우기", () => {
  const para =
    "학생과 보호자의 주소·연락처는 제가 읽거나 정리할 수 없는 개인정보입니다. 대신 우리 반 학생 명단과 인원을 정리해 드릴 수 있어요.";

  test("쉼표 하나만 다른 같은 문단은 하나만 남긴다(2026-12-11 7차: 거절 문단이 두 번)", () => {
    const twice = `${para}\n\n${para.replace("명단과", "명단과,")}`;
    expect(dropRepeatedParagraphs(twice)).toBe(para);
  });

  test("한 문단 안에서 문장 묶음이 두 벌이면 한 벌만", () => {
    expect(dropRepeatedParagraphs(`${para} ${para}`)).toBe(para);
  });

  test("짧은 줄과 다른 문단은 그대로", () => {
    const text = "감사합니다.\n\n감사합니다.\n\n다른 내용의 문단이 여기에 있습니다, 충분히 깁니다.";
    expect(dropRepeatedParagraphs(text)).toBe(text);
  });
});

describe("답의 줄인 날짜", () => {
  test("12/16~18은 12월 16일~18일로 읽는다", () => {
    expect(normalizeDates("12/16~18 기말고사, 12/14 16:20 상담")).toBe("12월 16일~18일 기말고사, 12월 14일 16:20 상담");
    expect(normalizeDates("12월 16일(수)~18 시험")).toBe("12월 16일(수)~18일 시험");
  });

  test("줄여 쓴 시험 날짜를 빠진 사실로 보지 않는다", () => {
    const answer = "다가오는 일: 12/16~18 2학기 기말고사";
    expect(keepAnswerFacts(answer, ["다가오는 일: 12월 16일(수)~18일(금) 2학기 기말고사(학교)"])).toBe(answer);
  });

  test("도구별 묶음이면 답이 다루지 않은 도구의 사실은 붙이지 않는다(#705)", () => {
    const answer = "| 수업 | 시간 | 수강/정원 |\n|---|---|---|\n| 1학년 국어 | 월2, 목3 | 0/20 |\n\n네 수업 모두 요일·교시가 겹치지 않습니다.";
    const groups = [["맡은 학생: 모두 30명", "기준: 2026 2학기"]];
    expect(keepAnswerFacts(answer, groups)).toBe(answer);
  });

  test("답이 그 도구의 주제를 다루면 빠진 사실은 붙인다", () => {
    const answer = "맡은 학생은 1학년 14명, 2학년 16명입니다.";
    const out = keepAnswerFacts(answer, [["맡은 학생: 모두 30명", "기준: 2026 2학기"], ["남은 일: 3건"]]);
    expect(out).toBe(`${answer}\n\n- 맡은 학생: 모두 30명\n- 기준: 2026 2학기`);
  });
});
