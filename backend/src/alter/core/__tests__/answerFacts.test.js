import { dropRepeatedParagraphs, factOnly, factsLeftOut, factsLeftOutNote, missingFacts, normalizeDates } from "../answerFacts.js";

describe("답이 꼭 전해야 할 사실", () => {
  test("합계와 기준이 빠지면 빠진 줄로 낸다(2026-12-11 7차: 학년별 인원 합계 159명과 기준 학기가 빠짐)", () => {
    const answer = "| 학년 | 학생 수 |\n|---|---|\n| 10학년 | 55 |\n| 11학년 | 50 |";
    expect(factsLeftOut(answer, ["합계 159명", "기준: 2026학년도 4쿼터"])).toEqual(["합계 159명", "기준: 2026학년도 4쿼터"]);
  });

  test("빠진 사실은 답 끝에 붙이지 않고 모델이 답 안에 넣어 다시 쓰게 한다(2026-12-12 재측정: 「다가오는 일」 줄)", () => {
    const note = factsLeftOutNote(["다가오는 일: 12월 16일(수)~18일(금) 2학기 기말고사(학교)"]);
    expect(note).toContain("- 다가오는 일: 12월 16일(수)~18일(금) 2학기 기말고사(학교)");
    expect(note).toContain("답 끝에 따로 덧붙이지 말고");
  });

  test("답이 이미 말한 사실은 붙이지 않는다(쉼표·띄어쓰기 달라도)", () => {
    const answer = "현재 학기(2026학년도 4쿼터) 재학생은 모두 1,159 명입니다.";
    expect(factsLeftOut(answer, ["합계 1159명", "기준: 2026학년도 4쿼터"])).toEqual([]);
  });

  test("모델에게 하는 지시 문장은 돌려보내지 않고 사실 문장만 남긴다(#1460 재검증: 「…쓰지 마세요」가 답에 나옴)", () => {
    expect(missingFacts("교사는 5명입니다.", ["학교에 속한 계정 전체는 49명입니다. 이 수를 교사 수로 쓰지 마세요"])).toEqual([
      "학교에 속한 계정 전체는 49명입니다.",
    ]);
    expect(missingFacts("답", ["이 값으로 바로 답하세요(검색하지 않아도 됩니다)."])).toEqual([]);
    expect(factOnly("이름에 「X」가 들어간 보드는 없습니다(전체 3개: A, B, C). 다른 보드를 표로 그리지 말고, 없다고 답하세요.")).toBe(
      "이름에 「X」가 들어간 보드는 없습니다(전체 3개: A, B, C).",
    );
    expect(factOnly("합계 1.5시간. 기준 2학기")).toBe("합계 1.5시간. 기준 2학기");
  });

  test("머리말의 숫자를 빠뜨리면 뒤가 이름 목록이어도 빠진 줄로 본다(#1475: 교사 9명 중 5명을 4명 중 0명으로 답함)", () => {
    const line = "교사 9명 중 이름에 「0」이 들어가지 않은 사람 5명: 가, 나, 다, 라, 마";
    expect(missingFacts("교사 4명 모두 이름에 0이 들어가 있어 없습니다.", [line])).toEqual([line]);
    expect(missingFacts("교사 9명 중 이름에 0이 없는 사람은 5명입니다: 가, 나, 다, 라, 마.", [line])).toEqual([]);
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
    expect(factsLeftOut("남은 입력이 있습니다.", ["남은 입력: 교사 입력 123개, 학생 입력 39개"])).toEqual([
      "남은 입력: 교사 입력 123개, 학생 입력 39개",
    ]);
  });

  test("단위 없는 사실은 숫자만 맞으면 말한 것으로 본다(8차: 표의 합계 159명 뒤에 '합계 159건'이 또 붙음)", () => {
    const answer = "| 학년 | 인원 |\n|---|---|\n| 10학년 | 55 |\n| **합계** | **159명** |\n\n기준은 2026학년도 4쿼터입니다.";
    expect(factsLeftOut(answer, ["합계 159", "기준: 2026학년도 4쿼터"])).toEqual([]);
  });

  test("쉼표로 이은 사실은 빠진 조각만 붙인다(8차: 학생 39개를 이미 말했는데 줄 전체를 되풀이)", () => {
    const answer = "반마다 교사 입력이 남았습니다. 학생 입력도 총 39개 남았습니다.";
    expect(missingFacts(answer, ["남은 입력: 교사 입력 123개, 학생 입력 39개"])).toEqual(["남은 입력: 교사 입력 123개"]);
  });

  test("빈 답과 사실 없음은 그대로", () => {
    expect(factsLeftOut("", ["합계 3명"])).toEqual([]);
    expect(factsLeftOut("답", undefined)).toEqual([]);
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
    expect(factsLeftOut(answer, ["다가오는 일: 12월 16일(수)~18일(금) 2학기 기말고사(학교)"])).toEqual([]);
  });

  test("도구별 묶음이면 답이 다루지 않은 도구의 사실은 내지 않는다(#705)", () => {
    const answer = "| 수업 | 시간 | 수강/정원 |\n|---|---|---|\n| 1학년 국어 | 월2, 목3 | 0/20 |\n\n네 수업 모두 요일·교시가 겹치지 않습니다.";
    const groups = [["맡은 학생: 모두 30명", "기준: 2026 2학기"]];
    expect(factsLeftOut(answer, groups)).toEqual([]);
  });

  test("답이 그 도구의 주제를 다루면 빠진 사실로 낸다", () => {
    const answer = "맡은 학생은 1학년 14명, 2학년 16명입니다.";
    const out = factsLeftOut(answer, [["맡은 학생: 모두 30명", "기준: 2026 2학기"], ["남은 일: 3건"]]);
    expect(out).toEqual(["맡은 학생: 모두 30명", "기준: 2026 2학기"]);
  });
});

test("마지막 줄이 앞의 문장을 되풀이하면 뺀다(#1159)", () => {
  const body = "통지표의 발급 설정은 아래와 같습니다.\n\n양식 목록에서 그 양식 줄의 「발급」 단추를 누르면 바꿀 수 있습니다.";
  expect(dropRepeatedParagraphs(`${body}\n\n양식 목록에서 그 양식 줄의 「발급」 단추를 누르면 바꿀 수 있습니다.`)).toBe(body);
  expect(dropRepeatedParagraphs(`${body}\n\n더 궁금한 점이 있으면 알려 주세요.`)).toBe(`${body}\n\n더 궁금한 점이 있으면 알려 주세요.`);
});
