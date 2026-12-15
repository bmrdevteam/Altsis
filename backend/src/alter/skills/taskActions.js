/**
 * "진행 중 작업"(#877)의 목록과 그만두기. 이어 하기는 planResume가 원본 카드 id로 한다.
 * 그만두면 원본 카드의 계획을 닫는다(기다리던 단계는 건너뜀). 저장한 것은 되돌리지 않는다.
 * 작업을 만든 사람만 그만둘 수 있고, 다른 턴이 단계를 하고 있으면 기다리게 한다.
 * 도메인을 import하지 않는다.
 */

import { AlterError } from "../core/errors.js";
import { closePlan } from "../core/stepPlan.js";
import { inProgress } from "../core/stepResume.js";
import { publicPlan } from "../tools/lib/planRedeem.js";
import { loadRecord, noteDispatch, setPlan } from "./confirmationStore.js";
import { closeTask, listOpenTasks, loadTask } from "./taskStore.js";

const TASK_ID_RE = /^[a-f0-9]{24}$/;

export const listMyTasks = ({ academyId, userId, seasonId }) => listOpenTasks(academyId, userId, { seasonId });

export const cancelMyTask = async ({ academyId, userId, taskId, now = Date.now() }) => {
  const id = String(taskId || "");
  if (!TASK_ID_RE.test(id)) throw new AlterError("INVALID_INPUT", 400, "작업 id가 올바르지 않습니다.");
  const task = await loadTask(academyId, id);
  if (!task || String(task.userId) !== String(userId)) throw new AlterError("NOT_FOUND", 404, "작업을 찾지 못했습니다.");
  const home = await loadRecord(academyId, task.cardId);
  const plan = home?.payload?.plan;
  if (!plan || plan.id !== id || String(home.actorId) !== String(userId)) {
    // 카드가 지워졌거나 다른 계획으로 바뀐 옛 사본이다. 그만두기는 그 사본을 닫는다(#1306: 지워지지 않던 사본).
    await closeTask(academyId, id, "replaced");
    return { id, cardId: String(task.cardId || ""), state: "replaced", steps: [], lines: [] };
  }
  if (inProgress(plan, now)) throw new AlterError("PLAN_BUSY", 409, "이 작업의 단계를 지금 하고 있습니다. 끝난 뒤 그만둘 수 있습니다.");
  const next = plan.state === "open" ? closePlan(plan, "cancelled") : plan;
  if (next !== plan) await setPlan(academyId, home.id, next);
  await noteDispatch({
    academyId,
    userId,
    role: home.payload?.role || "",
    skillId: home.skillId,
    kind: "write",
    decision: "cancel",
    reasonCode: "TASK_CANCEL",
    confirmationId: home.id,
    query: home.request,
    taskId: id,
  });
  return publicPlan({ plan: next, cardId: home.id });
};
