/**
 * 학교 대시보드 수치 읽기(관리자, #1159 P1): 학교 관리 「대시보드」 탭과 같은 수치를 대화로 답한다.
 * 「이번 학기 학생 몇 명이야?」「지난주 AI 얼마나 썼어?」「누가 Alt 제일 많이 써?」에 쓴다.
 *
 * 수치는 화면 컨트롤러와 같은 services/schoolDashboardStats.js buildSchoolDashboard가 낸다. 숫자·증감·순위는 코드가 문장으로 만들어
 * 모델이 표를 옮겨 적거나 셈하지 않는다. 라우트 미들웨어(isAdManager + requireSchoolManagerParam)는
 * hasAnySchoolManagerRole·isSchoolManager로 같은 기준을 다시 본다.
 * 접속·저장 공간·AI 사용량은 아카데미 전체 수치라는 것을 답에 밝힌다(학교 칸이 없는 기록). 저장 공간은 S3를 훑어 느리므로 물을 때만 읽는다.
 */

import { schoolTabPath } from "../lib/screenPaths.js";
import { z } from "zod";
import { hasAnySchoolManagerRole, isSchoolManager } from "../../../utils/schoolManager.js";
import { defineTool } from "../defineTool.js";
import { wantsBoardWork } from "../lib/boardWork.js";

const PARTS = ["summary", "seasons", "traffic", "ai", "storage"];
const DEFAULT_PARTS = ["summary", "seasons", "traffic", "ai"];
const TOP_USERS = 5;
const TOP_FEATURES = 5;
const ACADEMY_ONLY = "접속·AI 사용량·저장 공간은 기록에 학교 구분이 없어, 대시보드 범위를 「이 학교」로 두든 「아카데미 전체」로 두든 늘 아카데미 전체 수치입니다. 범위를 바꿔도 달라지지 않고, 이 학교만의 접속·AI·저장 공간 수치는 Altsis 어디에도 없습니다.";
/** 운영위원회에 낼 현황 보고서에 「AI 사용량은 집계되지 않습니다」·「활성 학기」가 남았다(2026-12-28 office 32차 of-school-stats-real). */
const FOR_DOC = "이 수치로 문서를 쓰면 사용자가 부탁한 수치만 싣고, 묻지 않은 접속·AI 사용량·저장 공간과 「활성 학기」 같은 시스템 말은 문서에 쓰지 마세요. 자료를 읽은 사정이나 확인할 점은 문서가 아니라 답에 적습니다.";
const NOT_MANAGER = "학교 대시보드는 그 학교 관리자만 볼 수 있습니다. 이 계정으로는 수치를 읽지 않았습니다.";

const input = z
  .object({
    period: z.union([z.literal(7), z.literal(14), z.literal(30)]).optional().describe("접속·AI 수치 기간(일): 7, 14, 30. 기본 7"),
    scope: z.enum(["school", "academy"]).optional().describe("학생·교사·수업 수 범위: school 이 학교(기본), academy 아카데미 전체"),
    parts: z.array(z.enum(PARTS)).max(5).optional().describe("summary 학생·교사·수업, seasons 학기별, traffic 접속, ai AI 사용량, storage 저장 공간(느림, 물을 때만)"),
  })
  .strict();

const num = (value) => Number(value || 0).toLocaleString("ko-KR");
const gradeName = (grade) => (/^\d+$/.test(grade) ? `${grade}학년` : grade);
const alt = (value) => {
  const n = Number(value) || 0;
  return n >= 100 ? Math.round(n).toLocaleString("ko-KR") : String(Math.round(n * 10) / 10);
};
const bytes = (value) => {
  const n = Number(value) || 0;
  if (!n) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const at = Math.min(units.length - 1, Math.floor(Math.log(n) / Math.log(1024)));
  return `${Math.round((n / 1024 ** at) * 10) / 10} ${units[at]}`;
};

/** 증감 한 칸 → 「(지난 학기보다 +3, +5%)」. 비교할 값이 없으면 빈 글자. */
const deltaText = (delta, against) => {
  if (!delta || delta.absolute === null || delta.absolute === undefined) return "";
  const sign = delta.absolute > 0 ? "+" : "";
  const pct = delta.percent === null || delta.percent === undefined ? "" : `, ${delta.percent > 0 ? "+" : ""}${delta.percent}%`;
  return `(${against}보다 ${sign}${num(delta.absolute)}${pct})`;
};

const loadDashboard = async (ctx, schoolId, options) => {
  if (ctx.deps?.loadSchoolDashboard) return ctx.deps.loadSchoolDashboard(schoolId, options);
  const { buildSchoolDashboard } = await import("../../../services/schoolDashboardStats.js");
  return buildSchoolDashboard(ctx.academyId, schoolId, options);
};

const featureLabel = async (ctx) => {
  if (ctx.deps?.aiFeatureLabel) return ctx.deps.aiFeatureLabel;
  return (await import("../../../services/schoolDashboard.js")).aiFeatureLabel;
};

/**
 * AI를 많이 쓴 사람(이름 Alt). 사람 이름이라 summary가 아니라 topUsers 칸에 두고, MCP는 이 칸을 지운다(mcpRedact).
 * 학교 관리자에게는 그 학교 사람만 오므로 아카데미 순위로 말하지 않게 범위를 적는다.
 */
export const topUsersLine = (dashboard, parts) => {
  const { topUsers = [], topUsersScope } = dashboard?.aiUsage || {};
  if (!parts.includes("ai") || !topUsers.length) return "";
  const names = topUsers.slice(0, TOP_USERS).map((row) => `${row.userName} ${alt(row.totalAlts)} Alt`).join(", ");
  return topUsersScope === "school" ? `이 학교 사람 가운데: ${names}` : names;
};

/** 대시보드 객체 → 부분마다 한 줄. 모델은 이 문장을 그대로 전한다. */
export const dashboardLines = (dashboard, { parts, period, scope, label = (feature) => feature }) => {
  const lines = [];
  const where = scope === "academy" ? "아카데미 전체" : "이 학교";
  const { summary = {}, deltas = {}, seasonStats = [], trafficStats = [], aiUsage = {}, storageStats = [], meta = {} } = dashboard || {};
  if (parts.includes("summary")) {
    const against = meta.comparedTo === "previousSeason" ? "지난 학기" : "";
    const d = (key) => (against ? deltaText(deltas.summary?.[key], against) : "");
    lines.push(
      `활성 학기(${where}): 학생 ${num(summary.totalStudents)}명${d("totalStudents")}, 교사 ${num(summary.totalTeachers)}명${d("totalTeachers")}, 수업 ${num(summary.totalCourses)}개${d("totalCourses")}, 수강 신청 ${num(summary.totalEnrollments)}건${d("totalEnrollments")}.`
    );
    const grades = (summary.studentsByGrade || []).map((row) => `${row.grade ? gradeName(row.grade) : "학년 미등록"} ${num(row.count)}명`);
    if (grades.length) lines.push(`학년별 학생(${where}): ${grades.join(", ")}.`);
  }
  if (parts.includes("seasons") && seasonStats.length) {
    const rows = seasonStats.slice(0, 6).map((row) => `${row.year} ${row.term}${row.isActivated ? "(활성)" : ""} 학생 ${num(row.studentCount)}·교사 ${num(row.teacherCount)}`);
    lines.push(`학기별 등록(${where}, 최근 순): ${rows.join("; ")}${seasonStats.length > 6 ? ` 외 ${seasonStats.length - 6}개 학기` : ""}.`);
  }
  if (parts.includes("traffic")) {
    const requests = trafficStats.reduce((sum, row) => sum + (row.requests || 0), 0);
    const users = trafficStats.reduce((sum, row) => sum + (row.uniqueUsers || 0), 0);
    const avgUsers = trafficStats.length ? Math.round((users / trafficStats.length) * 10) / 10 : 0;
    const busiest = [...trafficStats].sort((a, b) => (b.uniqueUsers || 0) - (a.uniqueUsers || 0))[0];
    lines.push(
      `접속(아카데미 전체, 최근 ${period}일): 요청 ${num(requests)}건${deltaText(deltas.traffic?.requests, "그 앞 기간")}, 하루 평균 접속자 ${num(avgUsers)}명${busiest?.uniqueUsers ? `, 가장 많은 날 ${busiest.date} ${num(busiest.uniqueUsers)}명` : ""}.`
    );
  }
  if (parts.includes("ai")) {
    const daily = aiUsage.daily || [];
    const requests = daily.reduce((sum, row) => sum + (row.requests || 0), 0);
    const features = (aiUsage.byFeature || []).slice(0, TOP_FEATURES).map((row) => `${label(row.feature)} ${alt(row.totalAlts)} Alt`);
    lines.push(
      `AI 사용량(아카데미 전체, 최근 ${period}일): ${alt(aiUsage.totalAlts)} Alt, 요청 ${num(requests)}건${deltaText(deltas.ai?.requests, "그 앞 기간")}.${features.length ? ` 기능별: ${features.join(", ")}.` : ""}`
    );
  }
  if (parts.includes("storage")) {
    const total = storageStats.reduce((sum, row) => sum + (row.totalSize || 0), 0);
    const rows = storageStats.filter((row) => row.count).map((row) => `${row.name} ${bytes(row.totalSize)}(${num(row.count)}개)`);
    lines.push(`저장 공간(아카데미 전체): 모두 ${bytes(total)}${rows.length ? `: ${rows.join(", ")}` : ""}.`);
  }
  // 범위(이 학교/아카데미)를 바꾸라는 안내를 막는다: 이 수치들은 기록에 학교 칸이 없어 범위와 상관없다(#2438).
  if (["traffic", "ai", "storage"].some((part) => parts.includes(part))) lines.push(ACADEMY_ONLY);
  return lines;
};

export default defineTool({
  name: "get_school_dashboard", mcp: "read", studentData: false, mcpRedact: ["topUsers"],
  label: "학교 대시보드",
  activity: "학교 대시보드 수치 읽는 중",
  description:
    "학교 관리 「대시보드」 탭 수치를 읽습니다: 활성 학기 학생(학년별)·교사·수업·수강 신청 수(지난 학기 대비), 학기별 등록, 접속, AI 사용량(Alt, 많이 쓴 사람·기능), 저장 공간(storage, 물을 때만). 학교 관리자만.",
  input,
  permission: { roles: ["teacher"], access: "self" },
  readOnly: true,
  promptHints: ["학생·교사·수업 수, 접속, 학교 AI(Alt) 사용량, 저장 공간: get_school_dashboard 문장을 그대로 전하세요. AI를 많이 쓴 사람은 topUsers입니다."],
  include: (deps = {}) => wantsBoardWork(deps, "adminSetup"),
  async handler(ctx, args = {}) {
    const schoolId = String(ctx.school?._id || ctx.season?.school || "");
    if (!schoolId || !hasAnySchoolManagerRole(ctx.user) || !isSchoolManager(ctx.user, schoolId)) return { summary: NOT_MANAGER, error: NOT_MANAGER };
    const period = args.period || 7;
    const scope = args.scope || "school";
    const parts = (args.parts || []).length ? args.parts : DEFAULT_PARTS;
    const dashboard = await loadDashboard(ctx, schoolId, { period, scope, viewer: ctx.user, withStorage: parts.includes("storage") });
    const lines = dashboardLines(dashboard, { parts, period, scope, label: await featureLabel(ctx) });
    const topUsers = topUsersLine(dashboard, parts);
    return {
      summary: lines.join("\n"),
      guide: FOR_DOC,
      ...(topUsers ? { topUsers } : {}),
      links: [{ kind: "page", title: "학교 관리 「대시보드」 탭", path: schoolTabPath(schoolId, "대시보드") }],
    };
  },
});
