import i18n from "i18n";
import { gradeLabel, gradeValue } from "./gradeLabel";

describe("학년 표기", () => {
  afterEach(async () => {
    await i18n.changeLanguage("ko");
  });

  test("값에 「학년」이 이미 있으면 다시 붙이지 않는다", () => {
    expect([gradeLabel("1"), gradeLabel(2), gradeLabel("3학년"), gradeLabel(" 1 학년 "), gradeLabel("고1")]).toEqual(["1학년", "2학년", "3학년", "1학년", "고1학년"]);
    expect([gradeLabel(""), gradeLabel(undefined), gradeLabel(null)]).toEqual(["", "", ""]);
    expect(i18n.t("pages:docs.gradeSuffix", { grade: gradeValue("1학년") })).toBe(" · 1학년");
    expect(i18n.t("pages:docs.requestedOnGrade", { grade: gradeValue("2"), date: "3. 4." })).toBe("2학년 · 3. 4. 신청");
  });

  test("영어 화면에는 한글 끝말이 섞이지 않는다", async () => {
    await i18n.changeLanguage("en");
    expect([gradeLabel("1"), gradeLabel("3학년")]).toEqual(["Grade 1", "Grade 3"]);
    expect(i18n.t("pages:docs.gradeSuffix", { grade: gradeValue("1학년") })).toBe(" · Grade 1");
  });
});
