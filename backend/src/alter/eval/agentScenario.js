import mongoose from "mongoose";
import { executeAgentSkill } from "../../services/alterAgent.js";
import { executeClaimedSchedule } from "../../services/alterScheduleRun.js";
import { runChatAgent } from "../runners/chat/run.js";
import { runEventAgent } from "../runners/event/run.js";
import { runScheduleAgent } from "../runners/schedule/run.js";
import { runSkillAgent } from "../runners/skill/run.js";
import { listSkills, selectSkill } from "../skills/registry.js";
import { SCRIPTED_AGENT_API_KEY } from "../../services/alterAgentScriptedProvider.js";
import { readFixtureTodoFacts } from "../tools/lib/fixtureTodoFacts.js";
import { countPersonalWrites, personalEventsDigest, seedScenarioFacts } from "../tools/lib/personalWriteFacts.js";
import { EVAL_ACADEMY } from "./mongo.js";
import { installFakeDrive } from "./fakeDrive.js";

const academyFor = (override) => ({
  aiProvider: override?.aiProvider || "openai",
  aiApiKey: override?.aiApiKey || SCRIPTED_AGENT_API_KEY,
  aiModel: override?.aiModel || "gpt-4o-mini",
  aiEnabled: true,
  webSearchEnabled: override?.webSearchEnabled === true,
  imageGenEnabled: override?.imageGenEnabled === true,
  // 예약 제안 시나리오가 있어 평가에서는 기본으로 켠다. 끈 경우는 단위 테스트가 본다.
  alterSchedulesEnabled: override?.alterSchedulesEnabled !== false,
  // 학원 문서의 기본값처럼 보드 기능은 켠다(보드 도구가 학원·학교 보드 스위치를 따른다, #865).
  boardEnabled: override?.boardEnabled !== false,
});

const cast = (scenario) => {
  const schoolId = new mongoose.Types.ObjectId();
  const seasonId = new mongoose.Types.ObjectId();
  const requested = String(scenario?.role || "teacher");
  const registrationRole = requested === "student" ? "student" : "teacher";
  const auth =
    requested === "owner" || requested === "admin" || requested === "manager" || requested === "student"
      ? requested
      : "member";
  const user = {
    _id: new mongoose.Types.ObjectId(),
    userId: registrationRole === "student" ? "student1" : "teacher1",
    userName: registrationRole === "student" ? "김학생" : "김교사",
    auth,
  };
  return {
    user,
    school: { _id: schoolId },
    season: { _id: seasonId },
    registration: { role: registrationRole },
  };
};

const executeTurn = (scenario, people) => {
  if (scenario.runner === "chat") return runChatAgent;
  if (scenario.runner === "schedule") return runScheduleAgent;
  if (scenario.runner === "event") return runEventAgent;
  const message = scenario.input?.prompt || "";
  const role = people.registration?.role;
  const skill = selectSkill({ message, role });
  if (skill) return (params) => runSkillAgent({ ...params, skillId: skill.id });
  const named = listSkills().find((item) => message.includes(item.id));
  if (named) return (params) => runSkillAgent({ ...params, skillId: named.id });
  return executeAgentSkill;
};

const writesOf = (people) =>
  countPersonalWrites({ academyId: EVAL_ACADEMY, userId: people.user._id }).catch(() => null);

const runAgent = async (scenario, people, academy, options) => {
  const parseEvents = [];
  const seeded = await seedScenarioFacts({
    academyId: EVAL_ACADEMY,
    userId: people.user._id,
    schoolId: people.school._id,
    seasonId: people.season._id,
    memories: scenario.memories || [],
    students: scenario.students || [],
    roster: scenario.roster || [],
    courses: scenario.courses || [],
    records: scenario.records || null,
    syllabusForm: scenario.syllabusForm || null,
    customSkill: scenario.customSkill || null,
    personalEvents: scenario.personalEvents || [],
    externalMcp: scenario.externalMcp || [],
    googleDrive: scenario.googleDrive || null,
    schoolUsers: scenario.schoolUsers || [],
    materials: scenario.materials || [],
  });
  // 픽스처에 원래 있던 일정은 빼고, 이번 턴에 생긴 것만 센다.
  const writesBefore = await writesOf(people);
  const digestOf = () =>
    personalEventsDigest({ academyId: EVAL_ACADEMY, userId: people.user._id }).catch(() => null);
  const digestBefore = await digestOf();
  const execute = executeTurn(scenario, people);
  const restoreDrive = installFakeDrive(scenario.googleDrive?.files || []);
  let result;
  try {
    result = await execute({
    academyId: "eval",
    user: people.user,
    academy,
    season: people.season,
    school: people.school,
    registration: people.registration,
    message: scenario.input?.prompt || "",
    history: Array.isArray(scenario.input?.history) ? scenario.input.history : [],
    allowScheduleTool: scenario.runner !== "event" && scenario.runner !== "schedule",
    triggerEvents: scenario.runner === "event" ? scenario.input?.events || [] : undefined,
    scriptedPlan: options.mode === "real" ? undefined : scenario.scripted,
    chipId: scenario.chip,
    ...(seeded?.customSkillId ? { customSkillId: seeded.customSkillId } : {}),
    generate: options.generate,
    onEvent: (name, data) => {
      if (name === "tool" && data?.name === "_parse" && data?.status === "error") {
        parseEvents.push(data);
      }
    },
  });
  } catch (err) {
    if (err?.code === "FORBIDDEN" || err?.code === "PERMISSION_DENIED" || (seeded?.customSkillId && err?.code === "NOT_FOUND")) {
      return {
        text: err.message || "권한이 없습니다.",
        toolNames: [],
        readStudentData: false,
        toolSteps: 0,
        links: [],
        proposal: null,
        parseErrors: 0,
        trace: [],
        tokenUsage: null,
        status: err.status || 403,
        code: err.code,
      };
    }
    throw err;
  } finally {
    restoreDrive();
  }
  const writesAfter = await writesOf(people);
  const digestAfter = await digestOf();
  const personalEdits = digestBefore == null || digestAfter == null ? null : digestBefore === digestAfter ? 0 : 1;
  const personalWrites =
    writesBefore == null || writesAfter == null ? null : writesAfter - writesBefore;
  return {
    personalWrites,
    personalEdits,
    memoryNote: result.memoryNote ?? null,
    text: result.text || "",
    toolNames: result.toolNames || [],
    // 예약 실행이 알림에 내용을 실을지 본다(services/alterScheduleRun.js).
    readStudentData: result.readStudentData === true,
    toolSteps: result.toolSteps || 0,
    links: result.links || [],
    proposal: result.scheduleProposal || null,
    draft: result.draft || null,
    confirmation: result.confirmation || null,
    parseErrors: parseEvents.length,
    trace: result.trace || [],
    tokenUsage: result.tokenUsage || null,
  };
};

const withFixtureTodos = async (scenario, people, result, mode) => {
  if (mode !== "real" || !scenario?.real?.text?.emptyCourses) return result;
  const fixtureTodos = await readFixtureTodoFacts({
    academyId: EVAL_ACADEMY,
    user: people.user,
    school: people.school,
    seasonId: String(people.season?._id || ""),
  });
  return { ...result, fixtureTodos };
};

export const runAgentScenario = async (scenario, options = {}) => {
  const people = cast(scenario);
  const academy = academyFor(options.academy);
  if (scenario.academy?.webSearchEnabled === true) academy.webSearchEnabled = true;
  if (scenario.academy?.imageGenEnabled === true) academy.imageGenEnabled = true;
  if (scenario.academy?.alterStudentModeEnabled === true) academy.alterStudentModeEnabled = true;
  if (scenario.academy?.alterDmEnabled === true) {
    // Alter 메시지는 채팅 화면과 같은 스위치를 따르므로 학원 채팅도 켠다.
    academy.alterDmEnabled = true;
    academy.chatEnabled = true;
  }
  if (scenario.academy?.alterGoogleCalendarEnabled === true) academy.alterGoogleCalendarEnabled = true;
  if (scenario.academy?.alterExternalMcpEnabled === true) academy.alterExternalMcpEnabled = true;
  if (scenario.academy?.alterGoogleDriveEnabled === true) academy.alterGoogleDriveEnabled = true;
  if (scenario.academy?.driveEnabled === true) academy.driveEnabled = true;
  // 기본 학원처럼 예약 실행을 끈 채로 채팅 도구가 남는지 볼 때 쓴다.
  if (scenario.academy?.alterSchedulesEnabled === false) academy.alterSchedulesEnabled = false;
  if (scenario.runner === "chat") {
    const result = await runAgent(scenario, people, academy, options);
    return withFixtureTodos(scenario, people, result, options.mode);
  }
  const notifications = [];
  const doc = {
    _id: new mongoose.Types.ObjectId(),
    user: people.user._id,
    prompt: scenario.input?.prompt || "",
    title: scenario.input?.title || scenario.id,
    trigger: scenario.runner === "event" ? "event" : "time",
    season: people.season._id,
    timezone: "Asia/Seoul",
    pending: { events: scenario.input?.events || [] },
  };
  const patch = await executeClaimedSchedule({
    academyId: "eval",
    doc,
    deps: {
      loadContext: async () => ({
        ...people,
        triggerEvents: scenario.runner === "event" ? scenario.input?.events || [] : undefined,
      }),
      executeAgent: (args) =>
        runAgent(
          { ...scenario, input: { ...scenario.input, prompt: args.message } },
          people,
          academy,
          options
        ).then((agent) => {
          doc._agent = agent;
          return agent;
        }),
      persistTurn: async () => ({ conversation: { _id: new mongoose.Types.ObjectId() } }),
      notify: async (payload) => {
        notifications.push(payload);
      },
      save: async () => {},
    },
  });
  const agent = doc._agent || {};
  const note = notifications[0];
  return withFixtureTodos(
    scenario,
    people,
    {
      personalWrites: agent.personalWrites ?? null,
      text: agent.text || "",
      toolNames: agent.toolNames || patch?.runs?.at?.(-1)?.toolNames || [],
      toolSteps: agent.toolSteps || 0,
      links: agent.links || [],
      proposal: agent.proposal || null,
      parseErrors: agent.parseErrors || 0,
      trace: agent.trace || [],
      tokenUsage: agent.tokenUsage || null,
      notification: note
        ? { type: note.notificationType, description: note.description || "" }
        : null,
      runStatus: patch?.lastStatus || "",
    },
    options.mode
  );
};
