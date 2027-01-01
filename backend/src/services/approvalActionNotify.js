import { logger } from "../log/logger.js";
import {
  sendAutoNotification,
  isBoardNotificationEnabled,
  withdrawApprovalRequestNotices,
} from "./notifications.js";
import {
  collectStoredCirculatees,
  isCurrentApprover,
  recipientsForFinalApprovalResult,
} from "../utils/approvalLine.js";
import { notices } from "../notices/catalog.js";

function respondentOf(row) {
  if (!row?._respondent || !row?._respondentId) return null;
  return {
    user: row._respondent,
    userId: row._respondentId,
    userName: row._respondentName || "",
  };
}

/** 이 제출에서 더 결재할 것이 없는 사람의 「결재 요청」 알림을 거둔다. 결재 칸이 여럿이면 다른 칸의 차례가 남았을 수 있다. */
async function withdrawDoneRequest(academyId, form, row, userId) {
  const stillTheirs = form.fields.some((field) => {
    const key = String(field._id);
    return field.type === "approval" && isCurrentApprover(row.data?.get?.(key) ?? row.data?.[key], userId, field);
  });
  if (userId && !stillTheirs) {
    await withdrawApprovalRequestNotices({ academyId, entity: { type: "altSheetRow", id: row._id }, userId });
  }
}

/**
 * 단건·일괄 결재 후 요청/최종/중간 단계 알림.
 * 알림 실패는 결재 결과에 영향을 주지 않는다.
 */
export async function sendApprovalActionNotifications({
  academyId,
  board,
  form,
  row,
  fromUser,
  result,
  reason,
}) {
  if (!result?.ok || !row?._id) return;

  try {
    await withdrawDoneRequest(academyId, form, row, fromUser?.userId);
    if (result.finished) {
      const resultNotifEnabled = await isBoardNotificationEnabled(
        academyId,
        board.school,
        board,
        "altFormApprovalResult"
      );
      if (!resultNotifEnabled) return;

      const toUserList = recipientsForFinalApprovalResult({
        respondent: row._respondent
          ? {
              user: row._respondent,
              userId: row._respondentId,
              userName: row._respondentName,
            }
          : null,
        circulatees: collectStoredCirculatees(form, row.data),
        excludeUserIds: [fromUser?.userId],
      });
      if (toUserList.length === 0) return;

      await sendAutoNotification({
        academyId,
        toUserList,
        notificationType: "altFormApprovalResult",
        ...notices.approvalResult({
          form,
          rowData: row.data,
          approved: result.value.overallStatus === "approved",
          reason,
        }),
        relatedEntity: { type: "altSheetRow", id: row._id },
        fromUser,
      });
      return;
    }

    if (row._respondent) {
      const resultNotifEnabled = await isBoardNotificationEnabled(
        academyId,
        board.school,
        board,
        "altFormApprovalResult"
      );
      if (resultNotifEnabled) {
        const actedStep =
          result.value.steps?.[(result.value.currentStep || 1) - 1];
        const nextStep = result.value.steps?.[result.value.currentStep];
        await sendAutoNotification({
          academyId,
          toUserList: [
            {
              user: row._respondent,
              userId: row._respondentId,
              userName: row._respondentName,
            },
          ],
          notificationType: "altFormApprovalResult",
          ...notices.approvalStepApproved({
            form,
            rowData: row.data,
            actedLabel: actedStep?.label,
            nextLabel: nextStep?.label,
          }),
          relatedEntity: { type: "altSheetRow", id: row._id },
          fromUser,
        });
      }
    }

    if (result.nextApprover?.user) {
      const reqNotifEnabled = await isBoardNotificationEnabled(
        academyId,
        board.school,
        board,
        "altFormApprovalRequest"
      );
      if (reqNotifEnabled) {
        const stepLabel = result.value.steps[result.value.currentStep]?.label;
        await sendAutoNotification({
          academyId,
          toUserList: [result.nextApprover],
          notificationType: "altFormApprovalRequest",
          ...notices.approvalNeeded({ form, rowData: row.data, stepLabel }),
          relatedEntity: { type: "altSheetRow", id: row._id },
          fromUser,
          formName: form.title,
          boardName: board.name,
        });
      }
    }
  } catch (err) {
    logger.error(err?.message || "결재 알림 전송 실패");
  }
}

/**
 * 승인 취소 후 제출자·회람·다음 승인자에게 알린다.
 * 알림 실패는 취소 결과에 영향을 주지 않는다.
 */
export async function sendApprovalCancelNotifications({
  academyId,
  board,
  form,
  row,
  fromUser,
  result,
}) {
  if (!result?.ok || !result.cancelled || !row?._id) return;

  try {
    // 이름이 비면 종류 표가 기본 낱말(「이전 단계」) 문장을 고른다.
    const stepLabel = result.restoredStepLabel;
    const exclude = [fromUser?.userId];
    const respondent = respondentOf(row);

    if (result.reopenedFinal) {
      const enabled = await isBoardNotificationEnabled(
        academyId,
        board.school,
        board,
        "altFormApprovalResult"
      );
      if (!enabled) return;
      const toUserList = recipientsForFinalApprovalResult({
        respondent,
        circulatees: collectStoredCirculatees(form, row.data),
        excludeUserIds: exclude,
      });
      if (toUserList.length === 0) return;
      await sendAutoNotification({
        academyId,
        toUserList,
        notificationType: "altFormApprovalResult",
        ...notices.approvalReopened({ form, rowData: row.data, stepLabel }),
        relatedEntity: { type: "altSheetRow", id: row._id },
        fromUser,
      });
      return;
    }

    const resultEnabled = await isBoardNotificationEnabled(
      academyId,
      board.school,
      board,
      "altFormApprovalResult"
    );
    const told = new Set();
    if (resultEnabled && respondent && respondent.userId !== fromUser?.userId) {
      told.add(String(respondent.userId));
      await sendAutoNotification({
        academyId,
        toUserList: [respondent],
        notificationType: "altFormApprovalResult",
        ...notices.approvalStepCancelled({ form, rowData: row.data, stepLabel }),
        relatedEntity: { type: "altSheetRow", id: row._id },
        fromUser,
      });
    }

    const withdrawn = result.withdrawnApprover;
    if (
      !withdrawn?.user ||
      !withdrawn.userId ||
      withdrawn.userId === fromUser?.userId ||
      told.has(String(withdrawn.userId))
    ) {
      return;
    }
    const requestEnabled = await isBoardNotificationEnabled(
      academyId,
      board.school,
      board,
      "altFormApprovalRequest"
    );
    if (!requestEnabled) return;
    const nextLabel = result.value?.steps?.[result.value.currentStep + 1]?.label;
    await sendAutoNotification({
      academyId,
      toUserList: [withdrawn],
      notificationType: "altFormApprovalRequest",
      ...notices.approvalRequestWithdrawn({ form, rowData: row.data, nextLabel }),
      relatedEntity: { type: "altSheetRow", id: row._id },
      fromUser,
    });
  } catch (err) {
    logger.error(err?.message || "승인 취소 알림 전송 실패");
  }
}
