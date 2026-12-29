/**
 * 수업 목록(수강·개설·담당)의 요약 줄이 그리는 이름·값.
 * 목록은 `withItemIds(섹션, 요약)` 뒤 `goalItemLabel(item.id, item.label)`·`goalItemValue(item.value)`로 그린다.
 */
import i18n from "i18n";
import {
  appendEvaluationSummary,
  computeCreatedSummary,
  computeEnrolledSummary,
  computeMentoringBaseSummary,
  withItemIds,
} from "utils/computeCourseSummaries";
import { goalItemLabel, goalItemValue } from "pages/goals/goalItemLabel";

afterEach(async () => {
  await i18n.changeLanguage("ko");
});

const courses = [
  { _id: "c1", point: 2, time: [{}, {}], count: 3, limit: 10, teachers: [{ confirmed: true }] },
  { _id: "c2", point: 1, time: [{}], count: 4, limit: 12, teachers: [{ confirmed: false }] },
];
// 학교가 만든 평가 항목 이름이 정해진 항목과 같은 경우(「총 학점」「최대」)도 넣는다.
const formEvaluation = ["성취도", "총 학점", "최대"].map((label) => ({ label, auth: { view: { student: true } } }));
const evaluationData = [{ _id: "c1", evaluation: { 성취도: "A", "총 학점": "x" } }];

const rows = () => ({
  enrolled: withItemIds(
    "enrolled",
    computeEnrolledSummary({ courseList: courses, formEvaluation, evaluationData, maxCredit: 20, minCredit: 2 })
  ),
  created: withItemIds("created", computeCreatedSummary(courses)),
  mentoring: withItemIds(
    "mentoring",
    appendEvaluationSummary(computeMentoringBaseSummary(courses), [
      { label: "성취도", filled: 3, total: 7 },
      { label: "총 정원", filled: 0, total: 7 },
    ])
  ),
});
const drawn = (items: { id?: string; label: string; value: string }[]) =>
  items.map((item) => [goalItemLabel(item.id as string, item.label), goalItemValue(item.value)]);

describe("수업 목록의 요약 줄", () => {
  test("한국어 화면은 이름·값이 전과 같은 글자", () => {
    const all = rows();
    for (const items of Object.values(all)) {
      expect(drawn(items)).toEqual(items.map((item) => [item.label, item.value]));
    }
    expect(drawn(all.enrolled)).toEqual([
      ["수강 과목", "2과목"],
      ["총 학점", "3학점"],
      ["최대", "20"],
      ["최소", "2"],
      ["주간 수업 시수", "3시수"],
      ["성취도", "1/2"],
      ["총 학점", "1/2"],
      ["최대", "0/2"],
    ]);
    expect(drawn(all.created)).toEqual([
      ["개설 수업", "2개"],
      ["총 학점", "3학점"],
      ["총 수강생", "7명"],
      ["총 정원", "22명"],
      ["승인 완료", "1/2"],
    ]);
    expect(drawn(all.mentoring).slice(0, 1)).toEqual([["담당 수업", "2개"]]);
  });

  test("영어 화면은 정해진 항목만 영어로, 학교가 만든 평가 항목은 그대로", async () => {
    await i18n.changeLanguage("en");
    const all = rows();
    expect(drawn(all.enrolled)).toEqual([
      [i18n.t("pages:goals.item.courses"), "2 courses"],
      ["Total credits", "3 credits"],
      [i18n.t("pages:goals.item.max"), "20"],
      [i18n.t("pages:goals.item.min"), "2"],
      [i18n.t("pages:goals.item.slots"), "3 periods"],
      ["성취도", "1/2"],
      ["총 학점", "1/2"],
      ["최대", "0/2"],
    ]);
    expect(drawn(all.mentoring)).toEqual([
      ["Courses taught", "2"],
      ["Total credits", "3 credits"],
      [i18n.t("pages:goals.item.students"), "7"],
      ["Total capacity", "22"],
      [i18n.t("pages:goals.item.confirmed"), "1/2"],
      ["성취도", "3/7"],
      ["총 정원", "0/7"],
    ]);
    // 정해진 항목에는 한글이 남지 않는다
    for (const [label] of [...drawn(all.created), ...drawn(all.enrolled).slice(0, 5)]) {
      expect(label).not.toMatch(/[가-힣]/);
    }
  });

  test("id와 값은 화면 언어와 무관하게 그대로다", async () => {
    await i18n.changeLanguage("en");
    const { enrolled, mentoring } = rows();
    expect(enrolled.map((item) => item.id).slice(0, 2)).toEqual(["enrolled:수강 과목", "enrolled:총 학점"]);
    expect(enrolled[1].value).toBe("3학점");
    expect(mentoring.map((item) => item.id).slice(-2)).toEqual(["mentoring:eval:성취도", "mentoring:eval:총 정원"]);
  });
});
