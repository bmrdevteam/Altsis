/** 답이 말한 메뉴 길과 화면 바로가기가 같은 곳을 가리킨다(services/alterAnswerPage.js). */
import { answerPage, closedPlace, pageNamed, linksForAnswer } from "../../src/services/alterAnswerPage.js";

const teacher = { user: { auth: "member" }, registration: { role: "teacher" }, school: {} };
const guide = { kind: "guide", title: "안내: 목표", path: "/guide?doc=user-guide/goals" };
const goals = { kind: "page", title: "목표", path: "/goals" };

test.each([
  ["**보드 › 할 일** 화면으로 가시면 됩니다.", "/boards#todos"],
  ["**수업 › 담당 수업 › 수업 이름 › 평가**에서 씁니다.", "/courses#mentoring"],
  ["왼쪽 메뉴의 「수업」 › 「수강 현황」에서 봅니다.", "/courses#enrolled"],
  ["**설정 › 알림**에서 끕니다.", "/settings?tab=notification"],
])("%s → %s", (text, path) => {
  expect(answerPage(text, teacher).path).toBe(path);
});

test.each([
  ["길이 없는 답", "「목표」를 누릅니다.", teacher],
  ["처음 나온 길을 모르면 뒤의 길로 가지 않는다", "**관리 › 학기 › 권한**에서 바꿉니다. 교사는 **수업 › 담당 수업**에서 봅니다.", teacher],
  ["열 수 없는 탭", "**수업 › 담당 수업**에서 봅니다.", { ...teacher, registration: { role: "student" } }],
  ["신청 권한이 없는 사람", "**수업 › 수강 신청**에서 합니다.", teacher],
  ["드라이브를 끈 학교", "**보드 › 드라이브**에서 엽니다.", { ...teacher, school: { academyFeatures: { driveEnabled: false } } }],
])("바꾸지 않는다: %s", (_name, text, who) => {
  expect(answerPage(text, who)).toBeNull();
  expect(linksForAnswer(text, [goals, guide], who)).toEqual([goals, guide]);
});

test("안내가 정한 화면 대신 답의 화면을 앞에 두고, 안내를 읽지 않은 답은 그대로 둔다", () => {
  expect(linksForAnswer("**보드 › 할 일**", [goals, guide], teacher)).toEqual([{ kind: "page", title: "할 일", path: "/boards#todos" }, guide]);
  expect(linksForAnswer("**보드 › 할 일**", [], teacher)).toEqual([]);
});

test.each([
  ["가장 가까운 화면은 보드의 「드라이브」 탭입니다.", "/boards", teacher, "/boards#materials"],
  ["**관리 › 양식**을 연 뒤 **출력 양식** 탭을 고릅니다.", "/forms", teacher, "/forms#출력"],
  ["보드의 「드라이브」 탭입니다.", "/boards", { ...teacher, school: { academyFeatures: { driveEnabled: false } } }, "/boards"],
  ["보드 안의 「문서」 탭입니다.", "/boards", teacher, "/boards"],
])("안내가 정한 화면에서 답이 말한 탭을 연다: %s", (text, path, who, to) => {
  const [link] = linksForAnswer(text, [{ kind: "page", title: "화면", path }, guide], who);
  expect(link.path).toBe(to);
  expect(link.title === "화면").toBe(path === to); // 탭으로 바꾸면 이름도 그 탭이다
});

test("양식의 출력 탭은 양식을 볼 수 있는 사람에게만 연다", () => {
  const manager = { ...teacher, user: { ...teacher.user, auth: "admin" } };
  expect(pageNamed("출력 양식", manager)?.path).toBe("/forms#출력");
  expect(pageNamed("출력 양식", { user: { auth: "member" }, registration: { role: "student" } })).toBeNull();
});

describe("두 곳에 있거나 닫힌 이름", () => {
  const manager = { ...teacher, user: { auth: "admin" } };
  test("시간표는 내 시간표가 먼저이고, 학기에 등록되지 않은 관리자에게는 양식의 탭이다", () => {
    expect(pageNamed("시간표", manager).path).toBe("/courses#timetable");
    expect(pageNamed("시간표", { user: { auth: "admin" }, school: {} }).path).toBe("/forms#시간표");
    expect(pageNamed("양식 시간표", manager).path).toBe("/forms#시간표");
  });
  test("강의계획서 탭은 양식 관리자에게 열고, 교사에게는 있는 자리만 알려 준다", () => {
    expect(pageNamed("강의계획서", manager).path).toBe("/forms#강의계획서");
    expect(pageNamed("강의계획서", teacher)).toBeNull();
    expect(closedPlace("강의계획서", teacher)).toBe("양식 › 강의계획서");
  });
  test("결재는 탭이라고 부를 때만 문서의 탭이다. 보드의 결재는 할 일에 모인다", () => {
    expect(pageNamed("결재", teacher, { tab: true }).path).toBe("/docs#approvals");
    expect(pageNamed("결재", teacher)).toBeNull();
    expect(pageNamed("문서 결재", teacher).path).toBe("/docs#approvals");
    expect(pageNamed("결재", { ...teacher, registration: { role: "student" } }, { tab: true })).toBeNull();
    expect(answerPage("**문서 › 결재**에서 승인합니다.", teacher).path).toBe("/docs#approvals");
  });
  test("신청 권한이 닫힌 사람에게는 수강 신청이 있다는 것만 알린다", () => {
    expect(closedPlace("수강 신청", teacher)).toBe("수업 › 수강 신청");
    expect(closedPlace("수강 신청", { ...teacher, registration: { role: "teacher", permissionEnrollmentV2: true } })).toBe("");
    expect(closedPlace("없는 화면", teacher)).toBe("");
    expect(closedPlace("", teacher)).toBe("");
  });
});

describe("학교 관리의 탭", () => {
  const manager = { user: { auth: "admin" }, school: { _id: "s1" }, registration: { role: "teacher" } };
  test("답이 말한 관리 탭을 바로 연다", () => {
    expect(answerPage("**관리 › AI**의 「대화 보관」에서 정합니다.", manager)).toEqual({ kind: "page", title: "관리 › AI", path: "/admin/schools/s1#AI" });
    expect(answerPage("관리 › 켜고 끄기에서 켭니다.", manager).path).toBe("/admin/schools/s1#기능");
    expect(answerPage("관리 › 기록에서 항목을 만듭니다.", manager).path).toBe("/admin/schools/s1#기록");
  });
  test("관리자가 아니거나 학교를 모르면 안내가 정한 바로가기를 둔다", () => {
    expect(answerPage("관리 › AI에서 정합니다.", { ...manager, user: { auth: "member" } })).toBeNull();
    expect(answerPage("관리 › AI에서 정합니다.", { ...manager, school: {} })).toBeNull();
  });
  test("「기록 화면」은 기록 메뉴이고, 관리까지 말하면 관리의 탭이다", () => {
    expect(pageNamed("기록", manager).path).toBe("/archive");
    expect(pageNamed("관리 기록", manager).path).toBe("/admin/schools/s1#기록");
    expect(pageNamed("보드", manager).path).toBe("/boards");
  });
});

test("관리의 드라이브 용량과 삭제 탭도 이름으로 연다. 삭제는 아카데미 관리자에게만 보인다(#3223 136묶음)", () => {
  const at = (auth, features) => ({ user: { auth }, school: { _id: "s1", ...(features ? { academyFeatures: features } : {}) } });
  expect(pageNamed("관리 › 드라이브 용량", at("admin"))).toEqual({ kind: "page", title: "관리 › 드라이브 용량", path: "/admin/schools/s1#자료" });
  expect(pageNamed("관리 › 드라이브 용량", at("admin", { driveEnabled: false }))).toBeNull();
  expect(pageNamed("관리 › 삭제", at("admin")).path).toBe("/admin/schools/s1#삭제");
  expect(pageNamed("관리 › 삭제", at("manager"))).toBeNull();
  expect(pageNamed("삭제", at("admin"))).toBeNull();
});

describe("메뉴 안쪽의 화면을 부른 이름(#3223 168·169묶음)", () => {
  const manager = { user: { auth: "member" }, school: { _id: "s1" }, registration: { role: "teacher" } };
  test.each([
    ["기억", "/settings?tab=memory"],
    ["예약 실행", "/settings?tab=routine"],
    ["스킬", "/settings?tab=skills"],
    ["구글 연결", "/settings?tab=connections"],
    ["AI 앱 연결", "/settings?tab=mcp"],
    ["알림", "/notifications"],
    ["알림 설정", "/settings?tab=notification"],
  ])("%s", (name, path) => expect(pageNamed(name, manager)?.path).toBe(path));
  test("학생에게는 Alter 설정 메뉴가 없다", () => {
    expect(pageNamed("기억", { ...manager, registration: { role: "student" } })).toBeNull();
  });
  test("권한 설정은 학교 목록이 아니라 관리의 학기 탭이다", () => {
    expect(pageNamed("권한 설정", { ...manager, user: { auth: "admin" } })?.path).toBe("/admin/schools/s1#학기");
    expect(pageNamed("권한 설정", { ...manager, registration: { role: "student" } })).toBeNull();
  });
});
