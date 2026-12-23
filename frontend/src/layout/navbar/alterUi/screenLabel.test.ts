import i18n from "i18n";
import { screenLabel } from "./screenLabel";
import { SCREEN_NAME_KEYS, screenNameKey } from "./screenNames";
import { OTHER_CALENDAR_ALTER_LABEL } from "hooks/useRegisterAlterCalendar";
import { FORM_LIST_ALTER_LABEL } from "pages/admin/forms/formTabs";
import { COURSE_LIST_TAB } from "pages/courses/courseTabKeys";
import {
  ALTER_LABEL_COURSE_LIST,
  ALTER_LABEL_ENROLL,
  courseDraftAlterLabel,
  courseEvaluationAlterLabel,
  courseListAlterLabel,
  courseUsersAlterLabel,
} from "pages/courses/courseAlterText";
import {
  boardAlterLabel,
  docsAlterLabel,
  formBuilderAlterLabel,
  formResponseAlterLabel,
  formViewAlterLabel,
  postReadAlterLabel,
  postWriteAlterLabel,
  sheetAlterLabel,
} from "pages/boards/altBoard/boardAlterContext";

it("화면 이름: 준 이름 → 화면 종류 → 읽은 이름 → 일반", () => {
  expect(screenLabel({ label: "2학년 과학", pageType: "course" })).toBe("2학년 과학");
  expect(screenLabel({ pageType: "activity" })).toBe("활동");
  expect(screenLabel({ pageType: "board" }, "보드")).toBe("일반");
  expect(screenLabel(null, "시간표")).toBe("시간표");
  expect(screenLabel(undefined)).toBe("일반");
});

it("패널에만 보이는 이름이라 화면 언어를 따른다. 화면이 준 이름은 그대로", async () => {
  await i18n.changeLanguage("en");
  try {
    expect(screenLabel({ pageType: "activity" })).toBe("Activity");
    expect(screenLabel({ pageType: "syllabus-edit" })).toBe("Write syllabus");
    expect(screenLabel(undefined)).toBe("General");
    expect(screenLabel({ pageType: "board" })).toBe("General");
    expect(screenLabel({ label: "2학년 과학", pageType: "course" })).toBe("2학년 과학");
  } finally {
    await i18n.changeLanguage("ko");
  }
});

/** 화면들이 실제로 주는 고정 이름(값이 비었을 때의 이름). 화면 쪽 글자가 바뀌면 여기서 드러난다. */
const givenByScreens = [
  OTHER_CALENDAR_ALTER_LABEL,
  FORM_LIST_ALTER_LABEL,
  ALTER_LABEL_ENROLL,
  ALTER_LABEL_COURSE_LIST,
  ...Object.values(COURSE_LIST_TAB).map(courseListAlterLabel),
  courseDraftAlterLabel("add", ""),
  courseDraftAlterLabel("edit", ""),
  courseUsersAlterLabel(),
  courseEvaluationAlterLabel(),
  boardAlterLabel(undefined, false),
  boardAlterLabel(undefined, true),
  docsAlterLabel(undefined, false),
  formBuilderAlterLabel(undefined),
  formResponseAlterLabel(undefined, undefined, false),
  formViewAlterLabel(undefined, undefined, false, false),
  postReadAlterLabel(undefined),
  postWriteAlterLabel(undefined),
  sheetAlterLabel(undefined, undefined, false),
];

it("한국어 화면은 화면이 준 이름과 글자 하나 다르지 않다", () => {
  const names = Object.keys(SCREEN_NAME_KEYS);
  for (const name of givenByScreens) expect(names).toContain(name);
  for (const name of names) {
    expect(screenLabel({ label: name, pageType: "course" })).toBe(name);
    expect(screenLabel({ label: name })).toBe(name);
  }
});

it("영어 화면은 알려진 고정 이름만 바꾸고, 값이 낀 이름·학교가 지은 이름은 그대로", async () => {
  await i18n.changeLanguage("en");
  try {
    for (const name of Object.keys(SCREEN_NAME_KEYS)) {
      expect(screenLabel({ label: name, pageType: "course" })).not.toMatch(/[가-힣]/);
    }
    expect(screenLabel({ label: "캘린더", pageType: "calendar" })).toBe("Calendar");
    expect(screenLabel({ label: "문서 작성", pageType: "document" })).toBe("Write document");
    expect(screenLabel({ label: "담당 수업", pageType: "course-list" })).toBe("Courses I teach");
    // 값이 낀 이름
    expect(screenLabel({ label: "강의계획서 · 물리", pageType: "syllabus" })).toBe("강의계획서 · 물리");
    expect(screenLabel({ label: boardAlterLabel("우리 반", false), pageType: "course" })).toBe("보드 · 우리 반");
    expect(screenLabel({ label: courseDraftAlterLabel("add", "물리"), pageType: "syllabus-edit" })).toBe("수업 개설 · 물리");
    // 학교·안내서가 지은 이름은 글자가 같아도 그대로
    expect(screenLabel({ label: "평가", pageType: "archive" })).toBe("평가");
    expect(screenLabel({ label: "보드", pageType: "guide" })).toBe("보드");
    expect(screenNameKey("평가", "archive")).toBeNull();
    expect(screenNameKey("평가", "evaluation")).toBe("evaluation");
    expect(screenNameKey("toString")).toBeNull();
  } finally {
    await i18n.changeLanguage("ko");
  }
});
