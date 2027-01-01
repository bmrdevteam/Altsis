/**
 * 학교 대시보드 읽기(#1159 P1): 화면과 같은 계산(services/schoolDashboardStats.js)을 코드가 문장으로 만든다.
 */
import tool, { dashboardLines, topUsersLine } from "../defs/getSchoolDashboard.tool.js";

const manager = { _id: "u1", academyId: "acad", auth: "member", schools: [{ school: "s1", schoolAuth: "manager" }] };
const member = { ...manager, schools: [{ school: "s1", schoolAuth: "member" }] };
const DASH = {
  summary: { totalStudents: 120, totalTeachers: 14, totalCourses: 30, totalEnrollments: 410 },
  seasonStats: [{ year: "2026학년도", term: "2학기", isActivated: true, studentCount: 120, teacherCount: 14 }, { year: "2026학년도", term: "1학기", isActivated: false, studentCount: 117, teacherCount: 13 }],
  trafficStats: [{ date: "2026-12-14", requests: 900, uniqueUsers: 40 }, { date: "2026-12-15", requests: 1100, uniqueUsers: 60 }],
  storageStats: [],
  aiUsage: {
    daily: [{ requests: 20 }, { requests: 30 }],
    totalAlts: 123.4,
    topUsers: [{ userName: "김교사", totalAlts: 80.25 }, { userName: "이교사", totalAlts: 43.1 }],
    byFeature: [{ feature: "agent", totalAlts: 100 }, { feature: "evaluation_draft", totalAlts: 23.4 }],
  },
  deltas: { summary: { totalStudents: { absolute: 3, percent: 2.6 }, totalTeachers: { absolute: 1, percent: 7.7 }, totalCourses: { absolute: 0, percent: 0 }, totalEnrollments: { absolute: null, percent: null } }, traffic: { requests: { absolute: -100, percent: -4.8 } }, ai: { requests: { absolute: 10, percent: 25 } } },
  meta: { comparedTo: "previousSeason" },
};

const ctx = (user = manager, calls = []) => ({
  user,
  academyId: "acad",
  school: { _id: "s1" },
  deps: {
    loadSchoolDashboard: async (schoolId, options) => (calls.push([schoolId, options]), DASH),
    aiFeatureLabel: (feature) => ({ agent: "Alter 에이전트", evaluation_draft: "평가 초안" })[feature] || feature,
  },
});

describe("get_school_dashboard(#1159 P1)", () => {
  test("학생·교사·수업 수와 증감, 접속, AI 사용량을 코드가 문장으로 만들고, 저장 공간은 묻지 않으면 읽지 않는다", async () => {
    const calls = [];
    const out = await tool.handler(ctx(manager, calls), {});
    expect(calls).toEqual([["s1", { period: 7, scope: "school", viewer: manager, withStorage: false }]]);
    const lines = out.summary.split("\n");
    expect(lines[0]).toBe("활성 학기(이 학교): 학생 120명(지난 학기보다 +3, +2.6%), 교사 14명(지난 학기보다 +1, +7.7%), 수업 30개(지난 학기보다 0, 0%), 수강 신청 410건.");
    expect(lines[1]).toBe("학기별 등록(이 학교, 최근 순): 2026학년도 2학기(활성) 학생 120·교사 14; 2026학년도 1학기 학생 117·교사 13.");
    expect(lines[2]).toBe("접속(아카데미 전체, 최근 7일): 요청 2,000건(그 앞 기간보다 -100, -4.8%), 하루 평균 접속자 50명, 가장 많은 날 2026-12-15 60명.");
    expect(lines[3]).toBe("AI 사용량(아카데미 전체, 최근 7일): 123 Alt, 요청 50건(그 앞 기간보다 +10, +25%). 기능별: Alter 에이전트 100 Alt, 평가 초안 23.4 Alt.");
    // 사람 이름은 summary가 아니라 topUsers 칸에 있다(MCP는 이 칸을 지운다).
    expect(out.topUsers).toBe("김교사 80.3 Alt, 이교사 43.1 Alt");
    expect(out.links[0].path).toBe("/admin/schools/s1#대시보드");
  });

  test("저장 공간은 parts로 물을 때만 읽고, 학교 관리자가 아니면 읽지 않는다", async () => {
    const calls = [];
    await tool.handler(ctx(manager, calls), { parts: ["storage"], period: 30, scope: "academy" });
    expect(calls[0][1]).toEqual({ period: 30, scope: "academy", viewer: manager, withStorage: true });
    const lines = dashboardLines({ storageStats: [{ name: "보드 첨부", count: 3, totalSize: 3 * 1024 * 1024 }, { name: "채팅 파일", count: 0, totalSize: 0 }] }, { parts: ["storage"], period: 7, scope: "school" });
    expect(lines[0]).toBe("저장 공간(아카데미 전체): 모두 3 MB: 보드 첨부 3 MB(3개).");
    // 범위를 「이 학교」로 바꾸라는 안내를 막는 사실(#2438).
    expect(lines[1]).toMatch(/범위를 바꿔도 달라지지 않고, 이 학교만의 접속·AI·저장 공간 수치는 Altsis 어디에도 없습니다/);
    const denied = await tool.handler(ctx(member), {});
    expect(denied.error).toMatch(/학교 관리자만/);
  });

  test("학교 관리자에게 온 순위는 이 학교 사람이라고 밝힌다", () => {
    const aiUsage = { topUsers: [{ userName: "김교사", totalAlts: 2 }], topUsersScope: "school" };
    expect(topUsersLine({ aiUsage }, ["ai"])).toBe("이 학교 사람 가운데: 김교사 2 Alt");
    expect(topUsersLine({ aiUsage: { ...aiUsage, topUsersScope: "academy" } }, ["ai"])).toBe("김교사 2 Alt");
    expect(topUsersLine({ aiUsage }, ["traffic"])).toBe("");
  });
});
