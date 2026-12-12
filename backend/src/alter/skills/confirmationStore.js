/**
 * 확인 카드 저장소. 스킬 디스패치와 쓰기 도구가 같은 카드를 쓴다.
 * 부팅 경로가 Mongo 저장소를 등록하고, 등록 전에는 메모리에 둔다. 도메인을 import하지 않는다.
 */

import { issueConfirmation, publicConfirmation } from "../core/confirmation.js";
import { recordSkillAudit, resetAuditPort } from "./auditPort.js";

const memory = new Map();
let port = null;

const memoryKey = (academyId, id) => `${academyId || "local"}:${id}`;

export const registerConfirmationPort = (next) => {
  port = next && typeof next.save === "function" && typeof next.get === "function" ? next : null;
};

export const resetConfirmationStore = () => {
  memory.clear();
  port = null;
  resetAuditPort();
};

const saveRecord = async (academyId, record) => {
  if (port) return port.save(academyId, record);
  memory.set(memoryKey(academyId, record.id), record);
  return record;
};

export const loadRecord = async (academyId, id) => {
  if (port) return port.get(academyId, id);
  return memory.get(memoryKey(academyId, id)) || null;
};

/**
 * 카드를 쓴 것으로 바꾼다. 아직 쓰이지 않은 카드일 때만 바뀌고, 바꾼 요청만 true 를 받는다.
 * 읽은 뒤 저장하기까지 사이에 같은 카드로 다른 요청이 들어와도 실행은 한 번이다.
 * spend 가 없는 저장소는 예전처럼 덮어쓴다.
 */
export const spendRecord = async (academyId, next) => {
  if (port) {
    if (typeof port.spend === "function") return port.spend(academyId, next);
    await port.save(academyId, next);
    return true;
  }
  const key = memoryKey(academyId, next.id);
  const current = memory.get(key);
  if (!current || current.consumed) return false;
  memory.set(key, next);
  return true;
};

export const actorIdOf = (ctx) => String(ctx?.user?._id || ctx?.user?.id || "");
const schoolIdOf = (ctx) => String(ctx?.school?._id || ctx?.schoolId || "");

export const noteDispatch = async (entry) => {
  await recordSkillAudit(entry);
};

export const issueCard = async ({ academyId, ctx, skillId, stage, request, summary, title, payload, summaryLimit, details }) => {
  const record = issueConfirmation({
    skillId,
    stage,
    actorId: actorIdOf(ctx),
    schoolId: schoolIdOf(ctx),
    request,
    conversationId: ctx?.conversationId || "",
  });
  record.payload = payload || null;
  await saveRecord(academyId, record);
  return publicConfirmation(record, { title, summary, details, ...(summaryLimit ? { summaryLimit } : {}) });
};
