import i18n from "i18n";
import {
  computeArchiveSummary,
  computeBoardSummary,
  computeCreatedSummary,
  computeEnrolledSummary,
  computeMentoringBaseSummary,
  withItemIds,
} from "utils/computeCourseSummaries";
import { applyGoalTargets, buildStudentSections, buildTeacherSections, filterSummaryItems, parseSummaryCurrent } from "./goalItemCatalog";
import { goalChipLabels, goalItemLabel, goalItemValue, goalSectionLabel } from "./goalItemLabel";

afterEach(async () => {
  await i18n.changeLanguage("ko");
});

const catalogOptions = {
  evaluationLabels: ["성취도", "최대"],
  boardForms: [
    { formId: "f1", title: "독서 기록" },
    { formId: "f2", title: "" },
  ],
  formArchive: [{ label: "봉사 활동", authStudent: "edit", dataType: "array" }],
};
const sections = () => [...buildStudentSections(catalogOptions), ...buildTeacherSections(catalogOptions)];

const courses = [
  { _id: "c1", point: 2, time: [{}, {}], count: 3, limit: 10, teachers: [{ confirmed: true }] },
  { _id: "c2", point: 1, time: [{}], count: 4, limit: 12, teachers: [{ confirmed: false }] },
];
const summaries = () => [
  ...withItemIds("enrolled", computeEnrolledSummary({ courseList: courses, maxCredit: 20, minCredit: 2 })),
  ...withItemIds("created", computeCreatedSummary(courses)),
  ...withItemIds("mentoring", computeMentoringBaseSummary(courses)),
  ...computeBoardSummary({ submitted: 1, total: 3, forms: [{ formId: "f2", title: "", submitted: 0, required: 1 }] }),
  ...computeArchiveSummary([
    { label: "봉사 활동", count: 3, dataType: "array" },
    { label: "진로", count: 1 },
    { label: "자기소개", count: 0 },
  ]),
];

describe("목표 항목의 화면 이름", () => {
  test("한국어 화면은 관리 화면 목록의 이름·섹션 이름이 전과 같은 글자", () => {
    for (const section of sections()) {
      expect(goalSectionLabel(section.key, section.title)).toBe(section.title);
      for (const item of section.items) {
        expect(goalItemLabel(item.id, item.label)).toBe(item.label);
      }
    }
  });

  test("한국어 화면은 요약 줄의 이름과 값이 전과 같은 글자", () => {
    const items = summaries();
    expect(items.map((item) => item.value)).toEqual(
      expect.arrayContaining(["2과목", "3학점", "3시수", "2개", "7명", "22명", "3건", "입력됨", "미입력", "20", "1/2"])
    );
    for (const item of items) {
      expect(goalItemLabel(item.id as string, item.label)).toBe(item.label);
      expect(goalItemValue(item.value)).toBe(item.value);
    }
  });

  test("영어 화면은 정해진 항목만 영어로, 학교가 만든 항목은 그대로", async () => {
    await i18n.changeLanguage("en");
    expect(goalItemLabel("enrolled:총 학점", "총 학점")).toBe("Total credits");
    expect(goalItemLabel("created:총 학점", "총 학점")).toBe("Total credits");
    expect(goalItemLabel("mentoring:담당 수업", "담당 수업")).toBe("Courses taught");
    expect(goalItemLabel("board:전체 할 일", "필수 활동")).toBe("Required activities");
    expect(goalItemLabel("총 정원")).toBe("Total capacity");
    expect(goalItemLabel("board:form:f2", "양식")).toBe("Form");
    expect(goalSectionLabel("enrolled", "수강 현황")).toBe("Enrollment");

    // 학교가 만든 이름: 평가 항목·기록 양식·보드 활동. 정해진 항목과 이름이 같아도 id가 다르면 그대로 둔다.
    expect(goalItemLabel("enrolled:eval:성취도", "성취도")).toBe("성취도");
    expect(goalItemLabel("enrolled:eval:최대", "최대")).toBe("최대");
    expect(goalItemLabel("archive:봉사 활동", "봉사 활동")).toBe("봉사 활동");
    expect(goalItemLabel("archive:총 학점", "총 학점")).toBe("총 학점");
    expect(goalItemLabel("board:form:f1", "독서 기록")).toBe("독서 기록");
    expect(goalItemLabel("모르는 이름")).toBe("모르는 이름");
    expect(goalSectionLabel("custom", "우리 학교")).toBe("우리 학교");
  });

  test("영어 화면은 값의 단위 글만 바꾸고 숫자·비율은 그대로", async () => {
    await i18n.changeLanguage("en");
    expect(goalItemValue("2과목")).toBe("2 courses");
    expect(goalItemValue("3학점")).toBe("3 credits");
    expect(goalItemValue("3시수")).toBe("3 periods");
    expect(goalItemValue("2개")).toBe("2");
    expect(goalItemValue("7명")).toBe("7");
    expect(goalItemValue("3건")).toBe("3 entries");
    expect(goalItemValue("입력됨")).toBe("Entered");
    expect(goalItemValue("미입력")).toBe("Not entered");
    expect(goalItemValue("20")).toBe("20");
    expect(goalItemValue("1/2")).toBe("1/2");
    expect(goalItemValue("학점 미정")).toBe("학점 미정");
  });

  test("id와 다시 읽히는 값은 화면 언어와 무관하게 그대로다", async () => {
    await i18n.changeLanguage("en");
    const items = summaries();
    expect(items.map((item) => item.id)).toEqual(
      expect.arrayContaining(["enrolled:총 학점", "created:개설 수업", "mentoring:담당 수업", "board:전체 할 일", "archive:봉사 활동"])
    );
    const credits = items.find((item) => item.id === "enrolled:총 학점")!;
    expect(credits.value).toBe("3학점");
    expect(parseSummaryCurrent(credits)).toBe(3);
    const [withTarget] = applyGoalTargets({ items: { "enrolled:총 학점": { enabled: true, target: 10 } } }, [credits]);
    expect(withTarget.value).toBe("3/10");
    expect(goalItemValue(withTarget.value)).toBe("3/10");
  });
});

test("사이드바에서 이름이 겹치는 항목에만 묶음 이름을 붙인다(#2633)", () => {
  const labels = goalChipLabels([
    { id: "created:총 학점", label: "총 학점" },
    { id: "mentoring:총 학점", label: "총 학점" },
    { id: "created:개설 수업", label: "개설 수업" },
  ]);
  expect(labels.get("created:총 학점")).toBe(`${goalSectionLabel("created")} · 총 학점`);
  expect(labels.get("mentoring:총 학점")).toBe(`${goalSectionLabel("mentoring")} · 총 학점`);
  expect(labels.get("created:개설 수업")).toBe("개설 수업");
});

test("필수 활동의 합계는 이름이 바뀌기 전에 저장한 스위치를 그대로 따른다", () => {
  const items = computeBoardSummary({ submitted: 0, total: 1, forms: [{ formId: "f1", title: "필수 활동", submitted: 0, required: 1 }] });
  const shownIds = (saved: Record<string, boolean>) => filterSummaryItems({ items: saved }, "board", items).map(({ id }) => id);
  expect(shownIds({ "board:전체 할 일": false })).toEqual(["board:form:f1"]);
  expect(shownIds({ "board:__unsubmitted_by_form__": false })).toEqual(["board:전체 할 일"]);
});
