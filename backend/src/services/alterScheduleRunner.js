/**
 * Wires due Alter routines to Redis, the read-only agent, and notifications.
 */

import { Academy, AlterSchedule, User } from "../models/index.js";
import { client } from "../_database/redis/index.js";
import { logger } from "../log/logger.js";
import { resolveAlterContext } from "../alter/policy/access.js";
import { runEventAgent } from "../alter/runners/event/run.js";
import { runScheduleAgent } from "../alter/runners/schedule/run.js";
import { loadVisibleTriggerEvents } from "./alterEventAccess.js";
import { appendAlterTurn } from "./alterConversations.js";
import { sendAutoNotification } from "./notifications.js";
import {
  claimDueDocument,
  releaseClaimToken,
} from "./alterScheduleService.js";
import {
  executeClaimedSchedule as runClaimed,
  processDueAlterSchedules as runDue,
  runClaimedSlot,
} from "./alterScheduleRun.js";

const DEDUP_TTL = 24 * 60 * 60;

export const tryClaimSlot = async (key) => {
  try {
    const result = await client.v4.set(key, "1", { NX: true, EX: DEDUP_TTL });
    return result === "OK";
  } catch (err) {
    logger.error(`Redis alter schedule claim failed: ${err.message}`);
    return null;
  }
};

export const releaseSlot = async (key) => {
  try {
    await client.v4.del(key);
  } catch (err) {
    logger.error(`Redis alter schedule release failed: ${err.message}`);
  }
};

export const loadScheduleRunContext = async (academyId, doc) => {
  const user = await User(academyId).findById(doc.user);
  if (!user) {
    const err = new Error("사용자를 찾을 수 없어 건너뛰었습니다.");
    err.code = "SCHEDULE_USER_MISSING";
    err.skip = true;
    throw err;
  }
  try {
    const access = await resolveAlterContext(academyId, user, String(doc.season), {
      runner: "agent",
    });
    // 학원 스위치를 끄면 이미 만든 예약도 모델을 부르지 않고 건너뛴다.
    if (access.academy?.alterSchedulesEnabled !== true) {
      const off = new Error("예약 실행이 꺼져 있어 건너뛰었습니다.");
      off.code = "SCHEDULES_DISABLED";
      throw off;
    }
    const triggerEvents =
      doc.trigger === "event" ? await loadVisibleTriggerEvents(academyId, doc) : undefined;
    return { ...access, user, triggerEvents };
  } catch (err) {
    err.skip = true;
    throw err;
  }
};

const saveClaimed = (academyId, doc) => async (id, patch) => {
  if (doc.trigger === "event") {
    const claimedAt = doc.pending?.claimedThrough
      ? new Date(doc.pending.claimedThrough)
      : new Date();
    const debounce = doc.event?.debounceMs || 15 * 60 * 1000;
    const minInterval = doc.event?.minIntervalMs || 60 * 60 * 1000;
    const followUp = new Date(Date.now() + Math.max(debounce, minInterval));
    await AlterSchedule(academyId).updateOne({ _id: id, claimToken: doc.claimToken }, [
      {
        $set: {
          lastRunAt: patch.lastRunAt,
          lastStatus: patch.lastStatus,
          lastResultSummary: patch.lastResultSummary,
          claimUntil: null,
          claimToken: "",
          enabled: patch.enabled,
          runs: patch.runs,
          consecutiveErrors: patch.consecutiveErrors ?? 0,
          runDay: patch.runDay || "",
          runCount: patch.runCount || 0,
          "pending.claimedThrough": null,
          "pending.events": {
            $filter: {
              input: { $ifNull: ["$pending.events", []] },
              as: "evt",
              cond: { $gt: ["$$evt.at", claimedAt] },
            },
          },
        },
      },
      {
        $set: {
          nextRunAt: {
            $cond: [
              {
                $and: [
                  { $eq: ["$enabled", true] },
                  { $gt: [{ $size: { $ifNull: ["$pending.events", []] } }, 0] },
                ],
              },
              followUp,
              null,
            ],
          },
          "pending.droppedCount": {
            $cond: [
              { $gt: [{ $size: { $ifNull: ["$pending.events", []] } }, 0] },
              { $ifNull: ["$pending.droppedCount", 0] },
              0,
            ],
          },
        },
      },
    ]);
    return;
  }
  await AlterSchedule(academyId).updateOne(
    { _id: id, claimToken: doc.claimToken },
    { $set: patch }
  );
};

const countUserEventRuns = (academyId) => async (_academyId, doc, day) => {
  const rows = await AlterSchedule(academyId)
    .find({ user: doc.user, trigger: "event", runDay: day })
    .select("runCount")
    .lean();
  return rows.reduce((sum, row) => sum + (Number(row.runCount) || 0), 0);
};

export const executeClaimedSchedule = (args) =>
  runClaimed({
    ...args,
    deps: {
      loadContext: loadScheduleRunContext,
      executeAgent: (args) =>
        Array.isArray(args?.triggerEvents) ? runEventAgent(args) : runScheduleAgent(args),
      persistTurn: appendAlterTurn,
      notify: sendAutoNotification,
      save: saveClaimed(args.academyId, args.doc),
      userEventRuns: countUserEventRuns(args.academyId),
      ...(args.deps || {}),
    },
  });

const claimInAcademy = (academyId, now) =>
  claimDueDocument(AlterSchedule(academyId), now);

const releaseInAcademy = (academyId, doc) =>
  releaseClaimToken(AlterSchedule(academyId), doc);

export const processDueAlterSchedules = (deps = {}) => {
  const claim = deps.claim || claimInAcademy;
  const releaseMongo = deps.releaseMongo || releaseInAcademy;
  const runSlot =
    deps.runSlot ||
    ((slot) =>
      runClaimedSlot({
        ...slot,
        tryClaim: tryClaimSlot,
        release: releaseSlot,
        execute: executeClaimedSchedule,
      }));
  const academiesPromise = deps.academies
    ? Promise.resolve(deps.academies)
    : // 예약 실행을 끈 학원은 잡지도 않는다. 잡고 건너뛰면 한 번 예약이 지나간 것으로 처리돼 꺼진다.
      Academy.find({ isActivated: true, alterSchedulesEnabled: true }).select("academyId").lean();
  return academiesPromise.then((academies) =>
    runDue({
      ...deps,
      academies,
      claim,
      runSlot,
      releaseMongo,
    })
  );
};
