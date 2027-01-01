import i18n from "i18n";
import { screenLabel } from "./screenLabel";
import { conversationListTitle, listScreenTag } from "./conversationLabels";
import { driveFileScreen, SCREEN_NAME_KEYS, screenNameKey } from "./screenNames";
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

it("학교 관리의 탭은 제목과 같은 말이라 한 번만, 화면 언어로 적는다", async () => {
  expect(screenLabel(null, "드라이브 용량 · 자료")).toBe("드라이브 용량");
  expect(screenLabel(null, "햇살중 · 대시보드")).toBe("햇살중 · 대시보드");
  await i18n.changeLanguage("en");
  try {
    expect(screenLabel(null, "Dashboard · 대시보드")).toBe("Dashboard");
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

it("한국어 화면은 값이 낀 이름도 받은 글자 그대로다", () => {
  expect(screenLabel({ label: "기말 평가 · 2명", pageType: "assessment-grade" })).toBe("기말 평가 · 2명");
  for (const label of [docsAlterLabel("우리 반", false), docsAlterLabel("과학", true), postReadAlterLabel("소풍"), courseUsersAlterLabel("물리"), courseEvaluationAlterLabel("물리"), courseDraftAlterLabel("edit", "물리"), "강의계획서 · 물리", formBuilderAlterLabel("우리 반"), formViewAlterLabel("우리 반", "퀴즈", true, true)]) {
    expect(screenLabel({ label })).toBe(label);
    expect(listScreenTag({ contextLabel: label, title: "다른 제목" })).toBe(label);
  }
});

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
    // 값이 낀 이름: 화면이 붙인 머리말·꼬리말만 바꾸고 사용자 글(보드·수업 이름)은 그대로(#2728)
    expect(screenLabel({ label: "강의계획서 · 물리", pageType: "syllabus" })).toBe("Syllabus · 물리");
    expect(screenLabel({ label: boardAlterLabel("우리 반", false), pageType: "course" })).toBe("Board · 우리 반");
    expect(screenLabel({ label: courseDraftAlterLabel("add", "물리"), pageType: "syllabus-edit" })).toBe("Open a course · 물리");
    expect(screenLabel({ label: docsAlterLabel("우리 반", false), pageType: "docs" })).toBe("Board · 우리 반 · Documents");
    expect(screenLabel({ label: docsAlterLabel("과학 보드", true), pageType: "docs" })).toBe("과학 보드 · Documents");
    expect(screenLabel({ label: postReadAlterLabel("소풍 안내") })).toBe("Board post · 소풍 안내");
    expect(screenLabel({ label: courseUsersAlterLabel("물리") })).toBe("물리 · Users");
    expect(screenLabel({ label: courseEvaluationAlterLabel("물리") })).toBe("물리 · Evaluation");
    // 가운데 조각과 표에 없는 조각은 사용자 글이다
    expect(screenLabel({ label: "우리 반 · 활동 · 단원 퀴즈" })).toBe("우리 반 · 활동 · 단원 퀴즈");
    expect(listScreenTag({ contextLabel: "시간표·수강 수업", title: "내 수업 알려 줘" })).toBe("Timetable · enrolled courses");
    expect(conversationListTitle({ contextLabel: "보드 · 우리 반 · 문서", title: "새 대화" })).toBe("Board · 우리 반 · Documents");
    // 드라이브 파일: 대화에는 같은 글자로 남고, 목록은 화면 언어로 그린다
    expect(conversationListTitle({ contextLabel: driveFileScreen("발표.pptx"), title: "새 대화" })).toBe("Drive · 발표.pptx");
    // 꼬리의 사람 수(채점 화면 「제목 · 2명」)도 화면 언어로 — 수는 단수·복수로
    expect(screenLabel({ label: "기말 평가 · 2명", pageType: "assessment-grade" })).toBe("기말 평가 · 2 people");
    expect(screenLabel({ label: "기말 평가 · 1명", pageType: "assessment-grade" })).toBe("기말 평가 · 1 person");
    expect(screenLabel({ label: "3학년 2명", pageType: "assessment-grade" })).toBe("3학년 2명"); // 조각 전체가 수+명일 때만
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

it("양식 안의 발표·시트 칸이 열려 있으면 칸 이름을 붙인다", () => {
  expect(screenLabel({ label: "보드 · 보고서", pageType: "form-response", openSource: { label: "발표 자료" } })).toBe("보드 · 보고서 · 발표 자료");
  expect(screenLabel({ pageType: "activity", openSource: { label: "" } })).toBe("활동");
});
