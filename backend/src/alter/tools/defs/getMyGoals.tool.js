/**
 * 내 목표 진행(#1424): 목표 화면·사이드바 「목표」에 보이는 항목별 값(예: 학생 자기성찰 0/1, 봉사활동실적 0건).
 * 목표 화면과 같은 서비스(services/goals.js)를 같은 사용자·학교·학기로 부른다. 줄 규칙은 tools/lib/goalProgress.js.
 */

import { z } from "zod";
import { defineTool } from "../defineTool.js";
import { wantsBoardWork } from "../lib/boardWork.js";
import { goalProgressText } from "../lib/goalProgress.js";

const input = z.object({}).strict();

const loadGoals = async (ctx) => {
  if (ctx.deps?.loadGoals) return ctx.deps.loadGoals(ctx);
  const { getGoalsForUser } = await import("../../../services/goals.js");
  const schoolId = ctx.school?._id || ctx.season?.school;
  return getGoalsForUser(ctx.academyId, ctx.user, schoolId, ctx.season?._id || null);
};

export default defineTool({
  name: "get_my_goals", mcp: "read", studentData: false,
  label: "내 목표 진행",
  activity: "목표 진행 읽는 중",
  description: "목표 화면·사이드바 「목표」의 항목별 진행 값(기록 입력, 보드 양식 낸 수/내야 할 수, 항목 목표 숫자). 학교의 목표 표시 설정은 manage_goal_display.",
  input,
  permission: { roles: ["teacher"], access: "self" },
  readOnly: true,
  untrustedOutput: true,
  // 일 갈래가 없는 보통 턴과 학기 준비(목표 표시) 갈래에만 싣는다. 보드·일정 턴의 도구 예산을 쓰지 않는다.
  include: (deps = {}) => !Array.isArray(deps.work) || deps.work.length === 0 || wantsBoardWork(deps, "adminSetup"),
  promptHints: [
    "목표 항목별 진행 값: get_my_goals.",
  ],
  async handler(ctx) {
    try {
      const goals = await loadGoals(ctx);
      const { summary, answerGuide } = goalProgressText(goals || {});
      return { summary, answerGuide };
    } catch (err) {
      if (err?.status === 403) return { summary: "이 학교는 목표 기능을 쓰지 않습니다(학교 설정에서 꺼져 있음).", readOnly: true };
      if (err?.status === 404) return { summary: "지금 학교를 찾지 못해 목표를 읽지 못했습니다.", readOnly: true };
      throw err;
    }
  },
});
