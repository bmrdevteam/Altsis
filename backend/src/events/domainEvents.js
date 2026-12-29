/**
 * In-process domain event bus. This module does not import Alter.
 * runners/event subscribes and queues routines.
 *
 * Names: approval_requested, form_submitted, form_posted, calendar_created, dm_received.
 *
 * Payload:
 * {
 *   academyId: string,
 *   entityType?: string,
 *   entityId?: string,
 *   actorUserId?: string,
 *   title?: string,
 *   formName?: string,     // 양식 이름. 프롬프트에 보인다.
 *   boardName?: string,    // 보드 이름. 프롬프트에 보인다.
 *   kind?: "approval" | "submission" | "post",
 *   formId?: string,
 *   boardId?: string,
 *   calendarScope?: "school" | "personal",
 *   senderUserId?: string,
 *   recipientUserId?: string,
 *   recipientUserIds?: string[],
 *   notificationType?: string,
 * }
 */

import { EventEmitter } from "node:events";
import { logger } from "../log/logger.js";

export const DOMAIN_EVENT_NAMES = [
  "approval_requested",
  "form_submitted",
  "form_posted",
  "calendar_created",
  "dm_received",
];

const NAMES = new Set(DOMAIN_EVENT_NAMES);
const bus = new EventEmitter();

const reportSubscriberFailure = (name, err) => {
  logger.error(`domain event ${name} subscriber failed: ${err?.message || err}`);
};

/**
 * 이벤트는 양식 제출이나 메시지 전송처럼 이미 끝난 쓰기 뒤에 나간다.
 * 구독자가 던지거나 거절해도 그 요청과 다른 구독자는 영향을 받지 않는다.
 */
export const onDomainEvent = (name, handler) => {
  if (!NAMES.has(name) || typeof handler !== "function") return () => {};
  const guarded = (payload) => {
    try {
      const result = handler(payload);
      if (result && typeof result.catch === "function") {
        result.catch((err) => reportSubscriberFailure(name, err));
      }
    } catch (err) {
      reportSubscriberFailure(name, err);
    }
  };
  bus.on(name, guarded);
  return () => bus.off(name, guarded);
};

export const emitDomainEvent = (name, payload = {}) => {
  if (!NAMES.has(name)) return;
  bus.emit(name, payload || {});
};
