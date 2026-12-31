/** 답이 말한 메뉴 길과 화면 바로가기가 같은 곳을 가리킨다(services/alterAnswerPage.js). */
import { pageNamed, answerPage, linksForAnswer } from "../../src/services/alterAnswerPage.js";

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
  expect(linksForAnswer(text, [{ kind: "page", title: "화면", path }, guide], who)[0].path).toBe(to);
});

test("양식의 출력 탭은 양식을 볼 수 있는 사람에게만 연다", () => {
  const manager = { ...teacher, user: { ...teacher.user, auth: "admin" } };
  expect(pageNamed("출력 양식", manager)?.path).toBe("/forms#출력");
  expect(pageNamed("출력 양식", { user: { auth: "member" }, registration: { role: "student" } })).toBeNull();
});
