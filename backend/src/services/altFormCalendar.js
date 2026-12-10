/**
 * 활동(AltForm) 마감일을 멤버별 개인 일정으로 맞춘다. 비공개·비활성 활동은 일정에서 뺀다.
 * 활동 화면(컨트롤러)과 Alter 설정 도구가 함께 쓴다.
 */

import { CalendarEvent } from "../models/index.js";
import { resolveFormMemberUsers } from "./altForms.js";
import { isBoardNotificationEnabled } from "./notifications.js";

/**
 * Form 마감일 → CalendarEvent 동기화 (멤버별 개인 일정)
 */
export async function syncFormCalendar(academyId, form, board, user) {
  const sourceIdPrefix = `altForm-${form._id}`;

  // 기존 school-scope 이벤트 정리 (레거시)
  await CalendarEvent(academyId).deleteMany({
    sourceType: "altForm",
    sourceId: sourceIdPrefix,
  });

  const clearMemberEvents = () =>
    CalendarEvent(academyId).deleteMany({
      sourceType: "altForm",
      sourceId: { $regex: `^${sourceIdPrefix}-` },
    });

  // 비공개·비활성 양식은 캘린더에서 제거
  if (form.isDraft || form.isActive === false) {
    await clearMemberEvents();
    return;
  }

  const enabled = await isBoardNotificationEnabled(
    academyId,
    board.school,
    board,
    "formDeadlineCalendar"
  );

  if (!enabled || !form.settings?.closeAt) {
    // 설정 비활성 또는 마감일 없음 → 멤버별 이벤트도 삭제
    await clearMemberEvents();
    return;
  }

  const closeAt = new Date(form.settings.closeAt);
  const members = await resolveFormMemberUsers(academyId, form, board);

  const currentSourceIds = new Set();
  const ops = [];

  for (const member of members) {
    const sourceId = `${sourceIdPrefix}-${member.user}`;
    currentSourceIds.add(sourceId);

    ops.push({
      updateOne: {
        filter: { sourceType: "altForm", sourceId },
        update: {
          $set: {
            title: `${form.title} 마감`,
            description: "",
            start: closeAt,
            end: closeAt,
            isAllDay: true,
            scope: "personal",
            user: member.user,
            sourceType: "altForm",
            sourceId,
            color: "#ea4335",
          },
        },
        upsert: true,
      },
    });
  }

  if (ops.length > 0) {
    await CalendarEvent(academyId).bulkWrite(ops, { ordered: false });
  }

  // 탈퇴한 멤버의 이벤트 정리
  await CalendarEvent(academyId).deleteMany({
    sourceType: "altForm",
    $and: [
      { sourceId: { $regex: `^${sourceIdPrefix}-` } },
      { sourceId: { $nin: Array.from(currentSourceIds) } },
    ],
  });
}
