import i18n from "i18n";
import { SURVEY_QUESTION_TYPES } from "./SurveyQuestionEditor";
import { SURVEY_CSV } from "./surveyCsv";

afterEach(async () => {
  await i18n.changeLanguage("ko");
});

describe("설문 문구", () => {
  test.each(["ko", "en"])("질문 유형마다 이름이 있다 (%s)", (lng) => {
    SURVEY_QUESTION_TYPES.forEach((type) =>
      expect(i18n.exists(`boards:survey.type.${type}`, { lng, fallbackLng: [] })).toBe(true)
    );
  });

  test("한국어 문구는 전과 같은 글자", () => {
    expect(SURVEY_QUESTION_TYPES.map((type) => i18n.t(`boards:survey.type.${type}`))).toEqual([
      "단일 선택", "복수 선택", "단답형", "장문형", "평점", "선형 배율", "드롭다운", "날짜", "파일 업로드",
    ]);
    expect(i18n.t("boards:survey.option", { n: 3 })).toBe("옵션 3");
    expect(i18n.t("boards:survey.r.leftDays", { d: 2, h: 5 })).toBe("2일 5시간 남음");
    expect(i18n.t("boards:survey.r.leftHours", { h: 5, m: 10 })).toBe("5시간 10분 남음");
    expect(i18n.t("boards:survey.r.progress", { done: 2, total: 5 })).toBe("2/5 질문 응답");
    expect(i18n.t("boards:survey.r.fileHint", { mb: 10, n: 1, max: 3 })).toBe("이미지, PDF, 문서 파일 허용 · 최대 10MB · 1/3개");
    expect(i18n.t("boards:survey.res.countPct", { n: 4, pct: 40 })).toBe("4명 (40%)");
    expect(i18n.t("boards:survey.res.scaleOf", { max: 5, n: 12 })).toBe("/ 5 (12명 응답)");
    expect(i18n.t("boards:survey.res.viewAll", { n: 12 })).toBe("전체 응답 보기 (12개)");
  });

  test("결과 CSV의 글자는 화면 언어와 상관없이 한국어", async () => {
    await i18n.changeLanguage("en");
    expect(SURVEY_CSV).toEqual({ respondent: "응답자", respondedAt: "응답일시", anonymous: "익명", filePrefix: "설문결과" });
  });
});
