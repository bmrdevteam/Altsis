/**
 * 목표 화면·사이드바의 진행 값(#1424). 「학생 자기성찰 0/1」은 목표 화면의 보드 양식 줄인데, Alter는 학교의 목표 표시
 * 설정(manage_goal_display)만 읽어 「학생 7개·교사 9개 항목」을 목표 개수로 답하고 진행 값은 찾지 못했다.
 *
 * 값은 목표 화면이 부르는 같은 서비스(services/goals.js getGoalsForUser)에서 읽고, 줄 만들기는 화면의
 * computeArchiveSummary·computeBoardSummary·applyGoalTargets(frontend/src/utils/computeCourseSummaries.ts,
 * pages/goals/goalItemCatalog.ts)와 같은 규칙을 따른다. 수업 섹션(수강 현황·개설 수업·담당 수업)은 화면이
 * 수업 목록에서 세므로 여기서 세지 않고 그렇다고 밝힌다.
 */

import { isItemEnabled } from "../../../constants/defaultGoalDisplay.js";
import { readItemPref } from "../../../services/goalDisplayCatalog.js";
import { isKeptFromAi } from "../../../utils/archiveKeptFromAi.js";

const withTarget = (items, row) => {
  if (row.total != null && row.total > 0 && row.current != null) return row;
  const target = readItemPref(items?.[row.id]).target;
  if (!target) return row;
  const current = Number.isFinite(row.current) ? row.current : Number(String(row.value).match(/\d+/)?.[0] || 0);
  return { ...row, current, total: target, value: `${current}/${target}` };
};

/** 기록 섹션 줄: 여러 건이면 「N건」, 한 칸이면 「입력됨·미입력」(0/1). */
export const archiveRows = (archive = []) =>
  archive.filter((row) => !isKeptFromAi(row)).map((row) => {
    const id = `archive:${row.label}`;
    if (row.dataType === "array" || row.count > 1) return { id, label: row.label, value: `${row.count}건` };
    return { id, label: row.label, value: row.count > 0 ? "입력됨(1/1)" : "미입력(0/1)", current: row.count > 0 ? 1 : 0, total: 1 };
  });

/** 보드 섹션 줄: 필수 활동의 합계, 양식마다 낸 수/내야 할 수. */
export const boardRows = (board) => [
  { id: "board:전체 할 일", label: "필수 활동", value: `${board?.submitted ?? 0}/${board?.total ?? 0}`, current: board?.submitted ?? 0, total: board?.total ?? 0 },
  ...(board?.forms || []).map((form) => ({
    id: `board:form:${form.formId}`,
    label: form.title || "양식",
    value: `${form.submitted}/${form.required}`,
    current: form.submitted,
    total: form.required,
  })),
];

const sectionRows = (display, rows) => rows.filter((row) => isItemEnabled(display?.items, row.id)).map((row) => withTarget(display?.items, row));

const line = (row) => `- ${row.label}: ${row.value}`;

/**
 * @param {{ role?: string, display?: object, archive?: object[], board?: object }} goals getGoalsForUser 결과
 * @returns {{ summary: string, count: number }}
 */
export const goalProgressText = (goals = {}) => {
  const display = goals.display || {};
  const roleName = goals.role === "teacher" ? "교사" : "학생";
  const parts = [];
  let count = 0;
  for (const [title, rows] of [
    ["기록", goals.archive ? sectionRows(display, archiveRows(goals.archive)) : []],
    ["보드", goals.board ? sectionRows(display, boardRows(goals.board)) : []],
  ]) {
    if (!rows.length) continue;
    count += rows.length;
    parts.push(`[${title}]`, ...rows.map(line));
  }
  const courseOn = ["enrolled", "created", "mentoring"].filter((key) => display[key] !== false);
  const notes = [
    `이 계정(${roleName}) 목표 화면의 기록·보드 항목 ${count}개입니다. 목표 화면과 사이드바에 보이는 값과 같습니다.`,
    courseOn.length ? "수강 현황·개설 수업·담당 수업 항목(학점·평가 입력 등)은 목표 화면이 수업 목록에서 세므로 여기에 없습니다. 물으면 get_my_courses로 읽으세요." : "",
  ].filter(Boolean);
  // 답 쓰는 법은 Alter 채팅에게만 준다(answerGuide, MCP는 지운다).
  const answerGuide =
    "사이드바에 어떤 항목을 띄울지는 사용자가 이 브라우저에서 고른 것이라 Alter가 볼 수 없습니다. 학교의 목표 표시 설정(manage_goal_display) 항목 수는 이 진행 값 수와 다르니 「목표 개수」로 섞어 답하지 마세요.";
  const body = parts.length ? parts.join("\n") : "목표 화면에 보일 기록·보드 항목이 없습니다.";
  return { summary: `[내 목표 진행]\n${body}\n${notes.join(" ")}`, answerGuide, count };
};
