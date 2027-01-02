/**
 * Single zod tool registry. Provider schemas are generated from each tool's input.
 */

import { evaluateSkillAccess } from "../policy/skillGate.js";
import { finalizeToolResult } from "./finalize.js";
import { noteToolRead } from "./lib/externalGuard.js";
import getMyTodos from "./defs/getMyTodos.tool.js";
import getMyGoals from "./defs/getMyGoals.tool.js";
import searchProductGuide from "./defs/searchProductGuide.tool.js";
import manageSchedule from "./defs/manageSchedule.tool.js";
import getTriggerEvents from "./defs/getTriggerEvents.tool.js";
import searchSchoolData from "./defs/searchSchoolData.tool.js";
import lookupCreditRules from "./defs/lookupCreditRules.tool.js";
import searchSchoolLibrary from "./defs/searchSchoolLibrary.tool.js";
import writeDocument from "./defs/writeDocument.tool.js";
import makeWebApp from "./defs/makeWebApp.tool.js";
import editDocument from "./defs/editDocument.tool.js";
import editWebApp from "./defs/editWebApp.tool.js";
import askUser from "./defs/askUser.tool.js";
import findSettings from "./defs/findSettings.tool.js";
import changeSetting from "./defs/changeSetting.tool.js";
import getCurrentScreen from "./defs/getCurrentScreen.tool.js";
import countScreenRows from "./defs/countScreenRows.tool.js";
import runCode from "./defs/runCode.tool.js";
import getPendingApprovals from "./defs/getPendingApprovals.tool.js";
import getFormSubmissionStatus from "./defs/getFormSubmissionStatus.tool.js";
import readActivity from "./defs/readActivity.tool.js";
import readFormResponses from "./defs/readFormResponses.tool.js";
import gradeResponses from "./defs/gradeResponses.tool.js";
import setGrading from "./defs/setGrading.tool.js";
import copyActivity from "./defs/copyActivity.tool.js";
import manageDrive from "./defs/manageDrive.tool.js";
import deleteBoard from "./defs/deleteBoard.tool.js";
import getCalendar from "./defs/getCalendar.tool.js";
import getMyCourses from "./defs/getMyCourses.tool.js";
import getClassroomUsage from "./defs/getClassroomUsage.tool.js";
import readAlterAudits from "./defs/readAlterAudits.tool.js";
import getMyStudents from "./defs/getMyStudents.tool.js";
import getCourseEvaluations from "./defs/getCourseEvaluations.tool.js";
import getStudentRecords from "./defs/getStudentRecords.tool.js";
import webSearch from "./defs/webSearch.tool.js";
import generateImage from "./defs/generateImage.tool.js";
import createCalendarEvent from "./defs/createCalendarEvent.tool.js";
import createReminder from "./defs/createReminder.tool.js";
import getMyCalendar from "./defs/getMyCalendar.tool.js";
import getMyDay from "./defs/getMyDay.tool.js";
import updateMyCalendarEvent from "./defs/updateMyCalendarEvent.tool.js";
import deleteMyCalendarEvent from "./defs/deleteMyCalendarEvent.tool.js";
import remember from "./defs/remember.tool.js";
import sendDirectMessage from "./defs/sendDirectMessage.tool.js";
import getGoogleCalendar from "./defs/getGoogleCalendar.tool.js";
import createGoogleCalendarEvent from "./defs/createGoogleCalendarEvent.tool.js";
import callExternalTool from "./defs/callExternalTool.tool.js";
import readDirectMessages from "./defs/readDirectMessages.tool.js";
import getGoogleDrive from "./defs/getGoogleDrive.tool.js";
import readMaterials from "./defs/readMaterials.tool.js";
import findMyForm from "./defs/findMyForm.tool.js";
import findTemplates from "./defs/findTemplates.tool.js";
import useTemplate from "./defs/useTemplate.tool.js";
import manageForm from "./defs/manageForm.tool.js";
import manageReminder from "./defs/manageReminder.tool.js";
import getSeasonSetup from "./defs/getSeasonSetup.tool.js";
import getSchoolDashboard from "./defs/getSchoolDashboard.tool.js";
import manageSeason from "./defs/manageSeason.tool.js";
import managePermissionExceptions from "./defs/managePermissionExceptions.tool.js";
import manageSchoolAi from "./defs/manageSchoolAi.tool.js";
import manageAiLibrary from "./defs/manageAiLibrary.tool.js";
import manageSchoolLinks from "./defs/manageSchoolLinks.tool.js";
import manageGoalDisplay from "./defs/manageGoalDisplay.tool.js";
import manageRegistrations from "./defs/manageRegistrations.tool.js";
import searchSchoolUsers from "./defs/searchSchoolUsers.tool.js";
import manageSchoolUser from "./defs/manageSchoolUser.tool.js";
import manageRecordForm from "./defs/manageRecordForm.tool.js";
import managePost from "./defs/managePost.tool.js";
import createActivity from "./defs/createActivity.tool.js";
import editActivity from "./defs/editActivity.tool.js";
import manageBoard from "./defs/manageBoard.tool.js";
import decideApprovals from "./defs/decideApprovals.tool.js";
import remindResponses from "./defs/remindResponses.tool.js";
import submitFormResponse from "./defs/submitFormResponse.tool.js";
import manageCourse from "./defs/manageCourse.tool.js";
import confirmCourse from "./defs/confirmCourse.tool.js";
import createCourse from "./defs/createCourse.tool.js";
import writePost from "./defs/writePost.tool.js";
import readBoardPosts from "./defs/readBoardPosts.tool.js";
import listMyBoards from "./defs/listMyBoards.tool.js";
import commentPost from "./defs/commentPost.tool.js";
import saveCourseEvaluations from "./defs/saveCourseEvaluations.tool.js";
import saveStudentRecords from "./defs/saveStudentRecords.tool.js";
import removeStudentRecords from "./defs/removeStudentRecords.tool.js";
import saveSyllabusInfo from "./defs/saveSyllabusInfo.tool.js";
import { normalizeModelArgs } from "./lib/modelText.js";
import { pinArgYears } from "../core/givenYears.js";
import { zoneOf } from "../core/time.js";

const TOOLS = [
  getMyTodos,
  getMyGoals,
  searchProductGuide,
  manageSchedule,
  getTriggerEvents,
  searchSchoolData,
  lookupCreditRules,
  searchSchoolLibrary,
  writeDocument,
  makeWebApp,
  editDocument,
  editWebApp,
  askUser,
  findSettings,
  changeSetting,
  getSeasonSetup,
  getSchoolDashboard,
  manageSeason,
  managePermissionExceptions,
  manageSchoolAi,
  manageAiLibrary,
  manageSchoolLinks,
  manageGoalDisplay,
  manageRegistrations,
  searchSchoolUsers,
  manageSchoolUser,
  manageRecordForm,
  getCurrentScreen,
  countScreenRows,
  runCode,
  getPendingApprovals,
  findMyForm,
  manageForm,
  getFormSubmissionStatus,
  readActivity,
  readFormResponses,
  gradeResponses,
  setGrading,
  copyActivity,
  findTemplates,
  useTemplate,
  deleteBoard,
  manageDrive,
  getCalendar,
  getMyCalendar,
  getMyDay,
  getMyCourses,
  getClassroomUsage,
  readAlterAudits,
  getMyStudents,
  getCourseEvaluations,
  saveCourseEvaluations,
  getStudentRecords,
  saveStudentRecords,
  removeStudentRecords,
  saveSyllabusInfo,
  webSearch,
  generateImage,
  createCalendarEvent,
  createReminder,
  manageReminder,
  createActivity,
  editActivity,
  manageBoard,
  decideApprovals,
  remindResponses,
  submitFormResponse,
  manageCourse,
  confirmCourse,
  createCourse,
  writePost,
  readBoardPosts,
  listMyBoards,
  commentPost,
  managePost,
  updateMyCalendarEvent,
  deleteMyCalendarEvent,
  remember,
  sendDirectMessage,
  readDirectMessages,
  getGoogleCalendar,
  createGoogleCalendarEvent,
  callExternalTool,
  getGoogleDrive,
  readMaterials,
];

const byName = new Map(TOOLS.map((tool) => [tool.name, tool]));

const asObject = (raw) => (raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {});

export const listTools = () => TOOLS.slice();

/** Hints for capabilities that are not in the tool list. The loop prints them as-is. */
export const disabledCapabilityHints = (deps = {}) =>
  TOOLS.flatMap((tool) => {
    if (tool.include(deps)) return [];
    const hint = typeof tool.disabledHint === "function" ? tool.disabledHint(deps) : tool.disabledHint;
    const text = String(hint || "").trim();
    return text ? [text] : [];
  });

export const getTool = (name) => byName.get(name) || null;

/**
 * Validate with zod when the payload matches. Invalid shapes fall through to
 * the handler, which keeps the previous clamp and default behavior.
 */
export const runTool = async (tool, ctx, rawArgs) => {
  if (ctx?.skillGate) {
    const decision = evaluateSkillAccess({
      actor: ctx.skillGate.actor,
      flags: ctx.skillGate.flags,
      chip: ctx.skillGate.chip,
      capability: tool.meta,
      phase: "execute",
    });
    if (decision.decision === "deny") {
      return finalizeToolResult(tool, {
        summary: decision.userMessage,
        error: "FORBIDDEN",
        readOnly: true,
      });
    }
  }
  // 글자 그대로의 「\n」을 줄바꿈으로(#1270, lib/modelText.js). 사용자가 해 없이 말한 날짜는 가까운 해로(core/givenYears.js).
  const raw = pinArgYears(normalizeModelArgs(asObject(rawArgs)), ctx?.userMessage ?? ctx?.message, ctx?.now ? new Date(ctx.now) : new Date(), zoneOf(ctx)).args;
  const parsed = tool.input.safeParse(raw);
  const input = parsed.success ? parsed.data : raw;
  const result = await tool.handler(ctx, input);
  // 학생 정보·남이 쓴 글을 읽은 턴을 표시한다(lib/externalGuard.js). 웹 검색·외부 도구는 나가는 글에서 읽은 학생 정보를 빼고
  // 예약 실행이 알림에 싣지 않으며(runAlterAgent의 readStudentData), 남의 글만으로는 쓰기 카드를 만들지 않는다(#880).
  noteToolRead(tool, ctx, result);
  // 후보가 버튼보다 많다는 사실은 모델이 아니라 되묻기 카드가 쓴다(lib/candidates.js candidatePool).
  if (result && typeof result === "object" && "candidatePool" in result) {
    const { candidatePool, ...rest } = result;
    if (candidatePool && ctx?.turnFacts) ctx.turnFacts.candidatePool = { ...candidatePool, tool: tool.name };
    return finalizeToolResult(tool, rest);
  }
  // 같은 도구를 정확한 이름으로 다시 불러 해냈으면 앞의 후보 사실은 끝났다(후처리가 되묻기 카드를 만들지 않게).
  if (ctx?.turnFacts?.candidatePool?.tool === tool.name && result && !result.error) delete ctx.turnFacts.candidatePool;
  return finalizeToolResult(tool, result);
};

/**
 * 정의(defineTool)의 칸 가운데 실행 고리가 그대로 읽는 칸. 예전엔 칸을 하나씩 옮겨 적어 새 칸이 빠졌다:
 * notFor가 빠져 「하지 않는 일」 사실이 안 붙었고(#1159 38R), stores가 빠져 「리마인더 없음」 되돌림이
 * 실제 턴에서 한 번도 걸리지 않았다(#1489 41R). 새 칸은 여기나 SERVER_ONLY_FIELDS 중 한쪽에 넣어야 시험이 통과한다.
 */
export const RUNTIME_FIELDS = Object.freeze([
  "name", "label", "activity", "description", "permission", "readOnly", "effect", "meta", "untrustedOutput",
  "chatOnly", "promptHints", "notFor", "stores", "makes", "findsWith", "together", "parameters", "arguments",
]);
/** 실행 고리에 넘기지 않는 칸(실행·미리 읽기는 아래에서 deps를 묶어 따로 만든다). */
export const SERVER_ONLY_FIELDS = Object.freeze([
  "input", "disabledHint", "include", "needsConfirm", "propose", "commit", "verify", "refresh", "handler", "preread", "judgeFacts", "judgeAsk",
  // MCP 내보내기와 학생 정보·화면·외부 글 표시(mcpExposure.js). 고리는 읽지 않고 레지스트리·MCP 서버가 본다.
  "mcp", "studentData", "needsScreen", "external", "mcpRedact", "mcpFixed", "mcpShares",
]);

export const toRuntimeTool = (tool, deps) => ({
  ...Object.fromEntries(RUNTIME_FIELDS.map((field) => [field, tool[field]])),
  chatOnly: tool.chatOnly === true,
  // 턴 앞 미리 읽기(agent/toolPrereads.js). 실행과 같은 deps로 부른다.
  preread: tool.preread ? (serverCtx, message) => tool.preread({ ...(serverCtx || {}), deps }, message) : undefined,
  async execute(serverCtx, rawArgs) {
    return runTool(tool, { ...(serverCtx || {}), deps }, rawArgs);
  },
});

/** Same selection as the previous createAgentTools flags. */
export const createAgentTools = (deps = {}) =>
  TOOLS.filter((tool) => tool.include(deps) || deps.cardTools?.includes(tool.name)).map((tool) => toRuntimeTool(tool, deps));

/** OpenAI function tools, or Anthropic tools with input_schema. */
export const toNativeTools = (provider, tools) => {
  const list = tools || createAgentTools();
  if (provider === "anthropic") {
    return list.map((tool) => ({
      name: tool.name,
      description: tool.description || "",
      input_schema: tool.parameters || { type: "object", properties: {} },
    }));
  }
  return list.map((tool) => ({
    type: "function",
    function: {
      name: tool.name,
      description: tool.description || "",
      parameters: tool.parameters || { type: "object", properties: {} },
    },
  }));
};

/** Gemini fence fallback. The argument line comes from the same zod schema. */
export const toFenceText = (tools) =>
  (tools || []).map((tool) => {
    const title = `${tool.name}${tool.label ? ` (${tool.label})` : ""}`;
    return `- ${title}: ${tool.description} 인자: ${tool.arguments || "{}"}`;
  }).join("\n");

export { finalizeToolResult };
