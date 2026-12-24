/**
 * 여러 사실을 이어 붙인 읽기 결과 줄의 조각 목록(다른 언어 화면용). 한국어 줄은 도구가 지금처럼 만들고,
 * 여기서는 그 줄과 같은 차례의 [열쇠, 값] 목록만 만든다(core/say.js의 sayParts). 옮길 틀이 없는 조각은 null —
 * 화면이 원문을 펼쳐 볼 수 있게 둔다. 틀은 core/sayingReadParts.js.
 */
import { isWaitingOnOthers } from "./todoProjection.js";

const TODO_KEYS = { "board:approve": "read.todo.approve", "board:unsubmitted": "read.todo.unsubmitted", "course:approve": "read.todo.courseApprove", "course:evaluation": "read.todo.courseEval" };

/**
 * 내 할 일의 종류별 건수 줄(defs/getMyTodos.tool.js의 todoSummary + 리마인더 줄)과 같은 차례의 조각.
 * @param {Array<{ kind?: string, pending?: number }>} boardItems 투영한 보드 할 일
 * @param {Array<{ kind?: string }>} courseItems 투영한 수업 할 일
 * @param {{ total?: number, upcoming?: number }} [reminders] 끝내지 않은 리마인더
 * @param {number} [done] 완료한 리마인더 수(한도보다 많으면 한도 + 1)
 * @param {number} [doneLimit] 완료한 리마인더를 세는 한도
 */
export const todoPieces = (boardItems = [], courseItems = [], reminders = {}, done = 0, doneLimit = 10) => {
  const pieces = [];
  if (!boardItems.length && !courseItems.length) pieces.push(["read.todo.none"]);
  else {
    const counts = new Map();
    let forms = 0;
    let subs = 0;
    for (const item of boardItems) {
      if (isWaitingOnOthers(item)) continue;
      if (item?.kind === "grade") (forms += 1), (subs += Number(item?.pending) || 0);
      else counts.set(`board:${item?.kind}`, (counts.get(`board:${item?.kind}`) || 0) + 1);
    }
    for (const item of courseItems) if (!isWaitingOnOthers(item)) counts.set(`course:${item?.kind}`, (counts.get(`course:${item?.kind}`) || 0) + 1);
    if (forms) pieces.push(subs ? ["read.todo.gradeSubs", { n: forms, subs }] : ["read.todo.grade", { n: forms }]);
    for (const [kind, n] of counts) pieces.push(TODO_KEYS[kind] ? [TODO_KEYS[kind], { n }] : null);
    if (!forms && !counts.size) pieces.push(["read.todo.noneMine"]);
    const outgoing = boardItems.filter((item) => item?.kind === "outgoing").length;
    const confirm = courseItems.filter((item) => item?.kind === "confirmPending").length;
    if (outgoing) pieces.push(["read.todo.waitOutgoing", { n: outgoing }]);
    if (confirm) pieces.push(["read.todo.waitConfirm", { n: confirm }]);
  }
  if (reminders?.total) pieces.push(["read.todo.reminders", { n: reminders.total, upcoming: reminders.upcoming || 0 }]);
  if (done) pieces.push(done > doneLimit ? ["read.todo.doneRemindersMore", { n: doneLimit }] : ["read.todo.doneReminders", { n: done }]);
  return pieces;
};

/**
 * 하루 정리의 머리 줄(defs/getMyDay.tool.js의 head)과 같은 차례의 조각. 날짜는 값(YYYY-MM-DD)으로 싣는다.
 * @param {{ from: string, to: string, days: number, today: string, classes: number, first?: string, events: number, mine: number, ahead?: number, clashes?: number }} facts
 */
export const dayHeadPieces = ({ from, to, days, today, classes, first = "", events, mine, ahead = 0, clashes = 0 }) => [
  days === 1 ? [from === today ? "read.day.today" : "read.day.date", { day: from }] : ["read.day.span", { day: from, dayTo: to }],
  first ? ["read.day.classesFirst", { n: classes, time: first }] : ["read.day.classes", { n: classes }],
  ["read.day.events", { n: events }],
  ["read.day.mine", { n: mine }],
  ahead ? ["read.day.ahead", { n: ahead }] : "",
  clashes ? ["read.day.clashes", { n: clashes }] : "",
];

/** 학교 사용자 줄의 기준 학기 조각(「(○○ 기준)」). */
export const userSeasonPiece = (season, seasonId) => (season ? ["read.users.asOf", { season }] : seasonId ? ["read.users.asOfNow"] : ["read.users.noSeason"]);

/**
 * 학교 사용자 머리 줄(defs/searchSchoolUsers.tool.js의 첫 문장)과 같은 차례의 조각.
 * 범위가 역할 하나(교사·학생·학부모·미등록)이거나 등급 하나일 때만 범위를 옮긴다. 이름 조건·학년·「등급 중 역할」은 옮길 틀이 없다(null).
 * @param {{ named?: boolean, level?: string, role?: string, grade?: string, season?: string, seasonId?: string, n: number, partial?: boolean, levels?: Record<string, number>, levelIds?: Record<string, string> }} facts
 */
export const userHeadPieces = ({ named = false, level = "", role = "", grade = "", season = "", seasonId = "", n, partial = false, levels = {}, levelIds = {} }) => {
  const one = !named && !grade && Boolean(level) !== Boolean(role) ? level || role : "";
  const scope = one ? `read.users.scope.${one}` : "";
  const head = named || grade || (level && role) ? null : !scope ? ["read.users.all", { n }] : role && season ? ["read.users.scopedIn", { season, scopeSay: scope, n }] : ["read.users.scoped", { scopeSay: scope, n }];
  return [
    head,
    partial ? ["read.users.orMore"] : "",
    userSeasonPiece(season, seasonId),
    ...Object.entries(levels).map(([label, count]) => (levelIds[label] ? [`read.users.level.${levelIds[label]}`, { n: count }] : null)),
  ];
};

/** 수업 평가 훑어보기의 화면 줄(「내 수업 n개 · 남은 입력: …」)과 같은 차례의 조각. school: 학교 전체 수업에서 찾은 줄. */
export const evalLeftPieces = (n, { teacher = 0, student = 0 } = {}, school = false) => [
  [school ? "read.eval.school" : "read.eval.mine", { n }],
  teacher && student ? ["read.eval.leftBoth", { teacher, student }] : teacher ? ["read.eval.leftTeacher", { n: teacher }] : ["read.eval.leftStudent", { n: student }],
];

/** 「내 수업」 줄의 조각을 「학교 수업」 줄의 조각으로(글은 부르는 쪽이 바꾼다). */
export const schoolEvalPieces = (parts = []) => parts.map((part) => [part.key === "read.eval.mine" ? "read.eval.school" : part.key, part.params]);

/** 학생 기록 줄(「○○: [이름에 …이 든 ]볼 수 있는 기록 항목 n개[(일부만)]」)의 조각. */
export const recordPieces = ({ who, n, total = 0, query = "", partial = false }) => [
  total ? ["read.recordsOf", { who, n, total }] : ["read.records", { who, n }],
  query ? ["read.recordsNamed", { query }] : "",
  partial ? ["read.recordsPartial"] : "",
];
