/**
 * Alter 작업 저장소(#877). 여러 단계로 나눈 요청(core/stepPlan.js의 계획)을 확인 카드 밖에도 남긴다.
 * 계획의 원본은 처음 확인 카드에 있고(confirmationStore), 계획이 바뀔 때마다 여기 사본을 갱신한다.
 * 화면은 이 사본으로 "진행 중 작업"을 보이고, 이어 하기는 원본 카드 id로 한다(planResume).
 *
 * 사본에는 모델이 적은 quote·도구 이름·저장 대상 id를 싣지 않는다. 마지막으로 바뀐 뒤 30일이 지나면 지운다.
 * 부팅 경로가 Mongo 저장소를 등록하고, 등록 전에는 메모리에 둔다. 도메인을 import하지 않는다.
 */

import { planExpired, planHead, planStatusLines, publicSteps } from "../core/stepPlan.js";

/** 작업 사본을 남겨 두는 기간(#877 Q1 A). */
export const TASK_KEEP_MS = 30 * 24 * 60 * 60 * 1000;
/** "진행 중 작업"에 보일 최대 수. */
export const OPEN_TASK_LIMIT = 5;

const memory = new Map();
let port = null;

const memoryKey = (academyId, id) => `${academyId || "local"}:${id}`;
const oneLine = (value, max) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);

export const registerTaskPort = (next) => {
  port = next && typeof next.save === "function" && typeof next.get === "function" ? next : null;
};

export const resetTaskStore = () => {
  memory.clear();
  port = null;
};

/**
 * 계획의 첫 단계는 계획을 건 확인 카드 자체다. 계획에는 남은 단계만 있어, 첫 카드를 눌러도 「0/1 완료」였다(#877 재검증).
 * 카드 상태로 첫 단계를 정한다: 눌렀으면 완료, 취소했으면 건너뜀, 아직이면 승인 필요.
 */
const headStep = (record) => {
  const status = record?.status === "consumed" ? "done" : record?.status === "cancelled" ? "skipped" : "awaiting";
  return { n: 0, purpose: "처음 확인 카드", status };
};

/** 카드와 계획으로 작업 사본을 만든다. */
export const taskFromPlan = (record, plan, now = Date.now()) => ({
  taskId: String(plan.id),
  cardId: String(record.id),
  userId: String(record.actorId || ""),
  schoolId: String(record.schoolId || ""),
  seasonId: String(record.payload?.seasonId || ""),
  conversationId: String(record.conversationId || ""),
  title: oneLine(String(record.request || "").split("\n")[0], 80),
  head: headStep(record),
  state: plan.state || "open",
  planExpiresAt: plan.expiresAt || "",
  // 승인 필요 단계는 카드가 언제까지 살아 있는지만 싣는다(카드 id는 싣지 않음). 지나면 대기로 보인다.
  steps: (plan.steps || []).map(({ n, purpose, status, reason, cardExpiresAt }) => ({
    n,
    purpose,
    status,
    ...(reason ? { reason } : {}),
    ...(status === "awaiting" && cardExpiresAt ? { cardExpiresAt } : {}),
  })),
  updatedAt: new Date(now).toISOString(),
  expiresAt: new Date(now + TASK_KEEP_MS).toISOString(),
});

/** 계획이 바뀐 뒤 사본을 갱신한다. 사본을 못 남겨도 카드와 계획은 그대로다. */
export const syncTask = async (academyId, record, plan, now = Date.now()) => {
  if (!record?.id || !plan?.id || !Array.isArray(plan.steps)) return false;
  const task = taskFromPlan(record, plan, now);
  if (port) return port.save(academyId, task);
  memory.set(memoryKey(academyId, task.taskId), task);
  return true;
};

export const loadTask = async (academyId, taskId) => {
  if (port) return port.get(academyId, taskId);
  return memory.get(memoryKey(academyId, taskId)) || null;
};

/** 진행 중인 작업: 열려 있고, 계획 시간이 남았고, 다음에 할 단계나 카드를 기다리는 단계가 있다. */
export const resumableTask = (task, now = Date.now()) => {
  if (task?.state !== "open" || planExpired({ expiresAt: task.planExpiresAt }, now)) return false;
  const head = planHead(task, now);
  return !!(head.step || head.awaiting);
};

/** 화면에 보일 작업. 이어 하기는 cardId로, 대화는 conversationId로 연다. */
export const publicTask = (task) => ({
  id: task.taskId,
  cardId: task.cardId,
  conversationId: task.conversationId || "",
  title: task.title || "",
  state: task.state,
  updatedAt: task.updatedAt ? new Date(task.updatedAt).toISOString() : "",
  // 첫 카드 단계를 앞에 둔다(완료 수가 요청 전체를 센다). 예전 사본에는 head가 없다.
  steps: [...(task.head ? [task.head] : []), ...publicSteps(task)],
  lines: planStatusLines(task),
});

/** 이 사용자의 이어 할 수 있는 작업. 같은 학기 것만(이어 하기가 학기를 다시 본다). 최근에 바뀐 것부터. */
export const listOpenTasks = async (academyId, userId, { seasonId = "", now = Date.now() } = {}) => {
  const user = String(userId || "");
  if (!user) return [];
  const rows = port
    ? await port.listOpen(academyId, user, OPEN_TASK_LIMIT * 4)
    : [...memory.entries()]
        .filter(([key, task]) => key.startsWith(`${academyId || "local"}:`) && task.userId === user && task.state === "open")
        .map(([, task]) => task)
        .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  return rows
    .filter((task) => resumableTask(task, now) && (!seasonId || task.seasonId === String(seasonId)))
    .slice(0, OPEN_TASK_LIMIT)
    .map(publicTask);
};
