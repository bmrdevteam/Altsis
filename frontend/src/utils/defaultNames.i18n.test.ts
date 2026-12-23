/**
 * 저장되는 기본 이름과 상수 문구는 「만드는·부르는 순간의 화면 언어」를 따른다(#2687).
 * 한국어 화면에서는 전과 글자 하나 다르지 않아야 한다.
 */
import i18n from "i18n";
import { STARTER_PALETTES, starterPaletteName, themeFromStarter, duplicateTheme, uniqueThemeName, LEGACY_THEME_NAME, DEFAULT_THEME_COLORS, CustomTheme } from "./themeLibrary";
import { freeImportTitle, readImportedForm } from "./formImport";
import { serializeFormRubricsExport, parseFormRubricImport } from "./formRubricJson";
import { liftNestedCirculationFields, defaultApprovalLine } from "./approvalLine";
import { sanitizeApprovalGroups, defaultApprovalStepLabel } from "./formApprovalGroup";
import { periodBackwardsMessage } from "./seasonPeriod";
import { leaveMessage } from "hooks/useLeaveGuard";
import { alterScheduleStatusLabel, describeAlterRoutine, describeAlterSchedule } from "./alterScheduleLabel";
import { ATTENDANCE_STATUS_OPTIONS } from "./attendance";
import {
  AUTH_MANAGER_VALUES, AUTH_PARENT_VALUES, AUTH_STUDENT_VALUES, AUTH_TEACHER_VALUES, authOptionLabels,
  getAuthManager, getAuthParent, getAuthParentText, getAuthStudent, getAuthStudentText, getAuthTeacher, getAuthTeacherText,
} from "types/schools";

const theme = (id: string, name: string): CustomTheme => ({ id, name, colors: { ...DEFAULT_THEME_COLORS }, recipe: null });
const block = [{ id: "b1" }];
const nestedCirculation: any[] = [
  { _id: "a", label: "결재", type: "approval", order: 0, approvalLine: { steps: [], circulation: { mode: "pick", users: [] } } },
];
const rubric = { id: "r", title: "", levels: [{ id: "l", label: "상", description: "" }] };

if (typeof globalThis.crypto?.randomUUID !== "function") {
  let seq = 0;
  Object.defineProperty(globalThis, "crypto", { configurable: true, value: { randomUUID: () => `id-${(seq += 1)}` } });
}

afterEach(() => i18n.changeLanguage("ko"));

describe("한국어 화면: 전과 같은 글자", () => {
  test("테마 이름", () => {
    expect(STARTER_PALETTES.map(starterPaletteName)).toEqual(["별무리 남색", "숲", "바다", "노을", "라벤더", "벚꽃", "밤하늘", "먹"]);
    expect(STARTER_PALETTES.map((s) => themeFromStarter(s, []).name)).toEqual(["별무리 남색", "숲", "바다", "노을", "라벤더", "벚꽃", "밤하늘", "먹"]);
    expect(themeFromStarter(STARTER_PALETTES[1], [theme("a", "숲")]).name).toBe("숲 2");
    expect(uniqueThemeName("  ", [])).toBe("새 테마");
    expect(duplicateTheme(theme("a", "바다"), []).name).toBe("바다 사본");
    expect(LEGACY_THEME_NAME).toBe("내 테마");
  });

  test("가져온 양식·루브릭·회람·그룹", () => {
    expect(readImportedForm({ type: "print", data: block }).form?.title).toBe("가져온 양식");
    const forms = [{ title: "가", type: "print" }, { title: "가 (가져옴)", type: "print" }];
    expect(freeImportTitle("가", "print", forms.slice(0, 1))).toBe("가 (가져옴)");
    expect(freeImportTitle("가", "print", forms)).toBe("가 (가져옴 2)");
    expect(serializeFormRubricsExport("", [rubric])).toMatchObject({ title: "루브릭", rubrics: [{ title: "루브릭" }] });
    expect(serializeFormRubricsExport("탐구", []).title).toBe("탐구 루브릭");
    expect(parseFormRubricImport([{ levels: [{ label: "상" }] }])[0].title).toBe("루브릭 1");
    expect(liftNestedCirculationFields(nestedCirculation)[1].label).toBe("회람");
    expect(sanitizeApprovalGroups([{ id: "g1", title: "", members: [] }])[0].title).toBe("그룹");
  });

  test("상수 문구와 예약 줄", () => {
    expect(leaveMessage()).toBe("저장하지 않은 변경사항이 있습니다. 저장하지 않고 나가시겠습니까?");
    expect(periodBackwardsMessage()).toBe("끝 날짜가 시작 날짜보다 앞섭니다.");
    expect(["ok", "skipped", "error", "running", undefined].map(alterScheduleStatusLabel)).toEqual(["완료", "건너뜀", "실패", "실행 중", "아직 없음"]);
    expect(describeAlterSchedule(null)).toBe("시각 없음");
    expect(describeAlterSchedule({ kind: "weekly", weekdays: [1, 3, 9], time: "08:00" })).toBe("매주 월, 수 08:00 (Asia/Seoul)");
    expect(describeAlterSchedule({ kind: "once" })).toBe("한 번 시각 미정 (Asia/Seoul)");
    expect(describeAlterSchedule({ kind: "once", onceAt: "2026-12-30T01:00:00.000Z" })).toBe(
      `한 번 ${new Date("2026-12-30T01:00:00.000Z").toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })} (Asia/Seoul)`
    );
    expect(describeAlterRoutine({ trigger: "event", event: { types: [] } })).toBe("이벤트 · 종류 없음 · 15분 모아서");
    expect(
      describeAlterRoutine({ trigger: "event", event: { types: ["approval_requested", "form_posted", "calendar_created", "x"], debounceMs: 60000 } })
    ).toBe("이벤트 · 결재 요청, 양식 게시, 일정, x · 1분 모아서");
  });

  test("권한 이름", () => {
    expect(authOptionLabels(AUTH_TEACHER_VALUES)).toEqual(["미설정", "모든 학생 조회 및 수정", "담당 학생 조회 및 수정", "모든 학생 조회만", "담당 학생 조회만"]);
    expect(authOptionLabels(AUTH_STUDENT_VALUES)).toEqual(["미설정", "조회", "조회 및 수정"]);
    expect(authOptionLabels(AUTH_MANAGER_VALUES)).toEqual(["미설정", "조회 및 수정"]);
    expect(authOptionLabels(AUTH_PARENT_VALUES)).toEqual(["미설정", "조회"]);
    expect(getAuthParentText(undefined)).toBe("미설정");
    expect(getAuthTeacherText("nope" as any)).toBe("미설정");
  });
});

describe("영어 화면: 만드는 순간의 언어로", () => {
  beforeEach(() => i18n.changeLanguage("en"));

  test("새로 만드는 이름은 영어, 서버와 맞춘 이름은 그대로", () => {
    expect(themeFromStarter(STARTER_PALETTES[1], []).name).toBe("Forest");
    expect(uniqueThemeName("", [])).toBe("New theme");
    expect(duplicateTheme(theme("a", "바다"), []).name).toBe("바다 copy");
    expect(LEGACY_THEME_NAME).toBe("내 테마");
    expect(readImportedForm({ type: "print", data: block }).form?.title).toBe("Imported form");
    expect(freeImportTitle("A", "print", [{ title: "A", type: "print" }, { title: "A (imported)", type: "print" }])).toBe("A (imported 2)");
    expect(serializeFormRubricsExport("Inquiry", [rubric])).toMatchObject({ title: "Inquiry rubric", rubrics: [{ title: "Rubric" }] });
    expect(liftNestedCirculationFields(nestedCirculation)[1].label).toBe("Circulation");
    expect(sanitizeApprovalGroups([{ id: "g1", title: "", members: [] }])[0].title).toBe("Group");
  });

  test("결재 단계 이름은 서버가 글자로 판별하므로 한국어로 둔다", () => {
    expect(defaultApprovalLine().steps[0].label).toBe("1차 승인");
    expect(defaultApprovalStepLabel(1)).toBe("2차 승인");
  });

  test("상수 문구는 부를 때 찾는다", () => {
    expect(leaveMessage()).toBe("You have unsaved changes. Leave without saving?");
    expect(periodBackwardsMessage()).toBe("The end date is before the start date.");
    expect(alterScheduleStatusLabel("ok")).toBe("Done");
    expect(describeAlterRoutine({ trigger: "time", schedule: { kind: "weekly", weekdays: [1], time: "08:00" } })).toBe("Weekly Mon 08:00 (Asia/Seoul)");
    expect(
      describeAlterRoutine({ trigger: "event", event: { types: ["form_submitted"], filters: { boardIds: ["b"] } } })
    ).toBe("Event · Submission · batched over 15 min · Filters: boards 1");
  });

  test("이름표는 펼쳐 두지 않는 한 언어를 따른다", () => {
    expect(ATTENDANCE_STATUS_OPTIONS.map((o) => o.label)).toEqual(["Present", "Late", "Left early", "Absent"]);
  });

  test("권한: 값은 그대로, 이름만 바뀌고 어느 언어의 이름이든 값으로 되돌린다", () => {
    for (const value of AUTH_TEACHER_VALUES) {
      expect(getAuthTeacher(getAuthTeacherText(value))).toBe(value);
      expect(getAuthTeacher(i18n.t("common:perm." + (value === "undefined" ? "unset" : value), { lng: "ko" } as any) as string)).toBe(value);
    }
    for (const value of AUTH_STUDENT_VALUES) expect(getAuthStudent(getAuthStudentText(value))).toBe(value);
    expect(getAuthStudent("조회 및 수정")).toBe("viewAndEdit");
    expect(getAuthManager("View and edit")).toBe("viewAndEdit");
    expect(getAuthParent("조회")).toBe("view");
    expect(getAuthParent("View")).toBe("view");
    expect(getAuthParent("")).toBe("undefined");
    expect(getAuthTeacher("")).toBeUndefined();
    expect(getAuthTeacher("모르는 이름")).toBe("undefined");
  });
});
