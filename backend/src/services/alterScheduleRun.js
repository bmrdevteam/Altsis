/**
 * Schedule execution without Redis, notifications, or the agent module.
 * Callers pass those in so tests stay free of their import graph.
 */

import { toPublicAlterError } from "../alter/core/errors.js";
import { withEventRunPrompt } from "../alter/runners/event/prompt.js";
import { logger } from "../log/logger.js";
import { runWithAlterFlag } from "./alterEvent.js";
import {
  MAX_ROUTINE_RUNS_PER_DAY,
  MAX_USER_EVENT_RUNS_PER_DAY,
  NOTIFY_MAX,
  nextStateAfterRun,
  seoulDay,
  skipReasonForCode,
  slotKey,
  truncateSummary,
} from "./alterScheduleTime.js";

/** 학생 정보를 돌려줄 수 있는 도구(alter/tools/registry.js의 STUDENT_DATA_TOOLS와 같게 둔다. 계약 테스트가 본다). */
export const SCHEDULE_STUDENT_DATA_TOOLS = new Set([
  "get_my_students",
  "get_pending_approvals",
  "get_current_screen",
  "count_screen_rows",
  "get_course_evaluations",
  "get_student_records",
  "get_form_submission_status",
  "search_school_data",
  "search_school_users",
  "get_google_drive_file",
]);
const STUDENT_DATA_TOOLS = SCHEDULE_STUDENT_DATA_TOOLS;

const skipError = (err) => {
  const code = err?.code || "";
  const skipCodes = new Set([
    "AI_NOT_ENABLED",
    "AI_NOT_ENABLED_FOR_SEASON",
    "AI_USAGE_LIMIT_EXCEEDED",
    "PERMISSION_DENIED",
    "SCHEDULE_USER_MISSING",
    "REGISTRATION_NOT_FOUND",
    "SEASON_NOT_FOUND",
    "ACADEMY_NOT_FOUND",
    "AI_API_KEY_NOT_SET",
    "SCHEDULES_DISABLED",
  ]);
  return err?.skip === true || skipCodes.has(code);
};

export const executeClaimedSchedule = async ({
  academyId,
  doc,
  preserveFutureSlot = false,
  deps = {},
}) => {
  const loadContext = deps.loadContext;
  const runAgent = deps.executeAgent;
  const persistTurn = deps.persistTurn;
  const notify = deps.notify;
  const save = deps.save;
  if (!loadContext || !runAgent || !persistTurn || !notify || !save) {
    throw new Error("schedule run deps are required");
  }

  const finish = async (status, summary, extra = {}) => {
    const patch = nextStateAfterRun(
      doc,
      {
        status,
        summary,
        conversationId: extra.conversationId,
        toolNames: extra.toolNames,
        at: extra.at || new Date(),
      },
      {
        preserveFutureSlot,
        claimedAt: doc?.pending?.claimedThrough || extra.at || new Date(),
      }
    );
    await save(doc._id, patch);
    return patch;
  };

  try {
    const ctx = await loadContext(academyId, doc);
    const eventRun = doc.trigger === "event";
    let message = doc.prompt;
    let triggerEvents = [];
    if (eventRun) {
      const day = seoulDay(new Date());
      const mine = doc.runDay === day ? Number(doc.runCount) || 0 : 0;
      const total = deps.userEventRuns
        ? await deps.userEventRuns(academyId, doc, day)
        : mine;
      if (mine >= MAX_ROUTINE_RUNS_PER_DAY || total >= MAX_USER_EVENT_RUNS_PER_DAY) {
        return finish("skipped", "오늘 실행 한도에 도달했습니다.");
      }
      triggerEvents = Array.isArray(ctx.triggerEvents) ? ctx.triggerEvents : [];
      if (!triggerEvents.length) {
        return finish("skipped", "확인할 수 있는 이벤트가 없습니다.");
      }
      message = withEventRunPrompt(doc.prompt);
    }
    const result = await runWithAlterFlag(() =>
      runAgent({
        academyId,
        user: ctx.user,
        academy: ctx.academy,
        season: ctx.season,
        school: ctx.school,
        registration: ctx.registration,
        message,
        history: [],
        allowScheduleTool: false,
        triggerEvents: eventRun ? triggerEvents : undefined,
      })
    );
    const saved = await persistTurn({
      academyId,
      userId: ctx.user._id,
      seasonId: String(doc.season),
      userMessage: doc.prompt,
      assistantMessage: result.text || "",
      skill: "agent",
      tokenUsage: result.tokenUsage,
      links: result.links || [],
      // 결과는 알림으로 알린다. 사용자가 보던 대화를 이 대화로 바꾸지 않는다.
      activate: false,
    });
    const conversationId = saved?.conversation?._id;
    const summary = truncateSummary(result.text || "");
    // 학생 명단·평가·기록(이나 학생 정보가 있을 수 있는 드라이브 파일)을 읽은 실행은 알림(메일로도 갈 수 있다)에 내용을 싣지 않는다. 내용은 Alter 대화에만 남긴다.
    const readStudents = (result.toolNames || []).some((name) => STUDENT_DATA_TOOLS.has(name));
    const notifyText = readStudents
      ? "학생 정보를 읽은 실행이라 결과는 Alter 대화에서 확인해 주세요."
      : truncateSummary(summary, NOTIFY_MAX);
    if (conversationId) {
      try {
        await notify({
          academyId,
          toUserList: [
            {
              user: ctx.user._id,
              userId: ctx.user.userId,
              userName: ctx.user.userName,
            },
          ],
          notificationType: doc.trigger === "event" ? "alterTrigger" : "alterSchedule",
          category: "Alter",
          title: doc.title || "예약 실행",
          description: notifyText,
          relatedEntity: { type: "alterConversation", id: conversationId },
        });
      } catch (err) {
        logger.error(`alter schedule notify failed ${doc._id}: ${err.message}`);
      }
    }
    return finish("ok", summary, { conversationId, toolNames: result.toolNames });
  } catch (err) {
    if (skipError(err)) {
      const reason = skipReasonForCode(err.code, err.message);
      logger.info(`alter schedule skipped ${doc._id}: ${reason}`);
      return finish("skipped", reason);
    }
    logger.error(`alter schedule run failed ${doc._id}: ${err.message}`);
    return finish("error", toPublicAlterError(err).message);
  }
};

export const runClaimedSlot = async ({
  academyId,
  doc,
  tryClaim,
  release,
  execute,
  releaseMongo = null,
}) => {
  const key = slotKey(academyId, doc);
  const claimed = await tryClaim(key);
  if (claimed === false) {
    if (releaseMongo) await releaseMongo(doc);
    return { ran: false, reason: "duplicate" };
  }
  try {
    const patch = await execute({ academyId, doc });
    return { ran: true, patch };
  } catch (err) {
    if (claimed === true && release) await release(key);
    throw err;
  }
};

export const processDueAlterSchedules = async (deps = {}) => {
  const academies = deps.academies || [];
  const claim = deps.claim;
  const runSlot = deps.runSlot;
  const releaseMongo = deps.releaseMongo;
  if (!claim || !runSlot) throw new Error("schedule tick deps are required");

  // 앞선 실행이 모델 응답을 기다리는 동안 시간이 흐른다. 묶음을 시작한 시각으로 잡으면
  // 뒤쪽 예약의 점유 기한이 그만큼 줄어, 실행 중에 다른 서버가 같은 예약을 다시 잡을 수 있다.
  // 그래서 잡을 때마다 그때의 시각을 쓴다. deps.now 는 테스트에서만 고정한다.
  const claimTime = () => deps.now || new Date();

  for (const academy of academies) {
    const academyId = academy.academyId || academy;
    if (!academyId) continue;
    for (let n = 0; n < 20; n += 1) {
      let doc = null;
      try {
        doc = await claim(academyId, claimTime());
        if (!doc) break;
        await runSlot({
          academyId,
          doc,
          releaseMongo: releaseMongo
            ? (row) => releaseMongo(academyId, row)
            : null,
        });
      } catch (err) {
        logger.error(`processDueAlterSchedules ${academyId}: ${err.message}`);
        if (doc && releaseMongo) {
          try {
            await releaseMongo(academyId, doc);
          } catch (_) {
            // leave the lease to expire
          }
        }
      }
    }
  }
};
