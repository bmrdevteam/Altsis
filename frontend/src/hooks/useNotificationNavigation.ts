import { useAppNavigate } from "hooks/useAppNavigate";
import useAPIv2 from "hooks/useAPIv2";
import { useAlter } from "contexts/alterContext";
import { TNotificationReceived } from "types/notification";
import { BOARD_TAB } from "utils/boardTabs";
import { altSheetRowNotificationPath } from "layout/navbar/altSheetRowNotificationPath";

const NAVIGABLE_TYPES = [
  "post",
  "enrollment",
  "syllabus",
  "calendarEvent",
  "reminder",
  "altSheetRow",
  "board",
  "altForm",
  "alterConversation",
  "docRequest",
  "docIssue",
];

/** 눌렀을 때 관련 화면으로 갈 수 있는 알림인지 */
export const isNavigableNotification = (
  notification: TNotificationReceived
): boolean =>
  !!notification.relatedEntity &&
  NAVIGABLE_TYPES.includes(notification.relatedEntity.type);

/** 알림의 관련 화면으로 이동한다 (종 메뉴·일정 패널 공용). */
const useNotificationNavigation = () => {
  const navigate = useAppNavigate();
  const { PostAPI, EnrollmentAPI, AltSheetRowAPI, AltFormAPI } = useAPIv2();
  const { openAlterConversation } = useAlter();

  const navigateFromNotification = async (
    notification: TNotificationReceived
  ) => {
    if (notification.relatedEntity?.type === "post") {
      try {
        const { post } = await PostAPI.RPost({
          params: { _id: notification.relatedEntity.id },
        });
        navigate(`/boards/${post.board}/post/${post._id}`);
      } catch {
        navigate("/boards");
      }
    } else if (notification.relatedEntity?.type === "enrollment") {
      try {
        const { enrollment } = await EnrollmentAPI.REnrollment({
          params: { _id: notification.relatedEntity.id },
        });
        navigate(`/courses/enrolled/${enrollment._id}`);
      } catch {
        navigate("/courses");
      }
    } else if (notification.relatedEntity?.type === "syllabus") {
      if (notification.notificationType === "classCancellation") {
        navigate("/courses");
      } else if (
        notification.notificationType === "classApproval" ||
        notification.notificationType === "classApprovalCancel"
      ) {
        navigate(`/courses/created/${notification.relatedEntity.id}`);
      } else {
        navigate(`/courses/${notification.relatedEntity.id}`);
      }
    } else if (
      notification.relatedEntity?.type === "calendarEvent" ||
      notification.relatedEntity?.type === "reminder"
    ) {
      navigate("/");
    } else if (notification.relatedEntity?.type === "board") {
      navigate(`/boards/${notification.relatedEntity.id}`);
    } else if (notification.notificationType === "formDeadline" && notification.relatedEntity?.type === "altForm") {
      // 교사에게 온 마감·제출 요청 결과: 그 활동의 응답 화면(제출 현황)을 연다.
      try {
        const { form } = await AltFormAPI.RAltForm({ params: { _id: notification.relatedEntity.id } });
        navigate(`/boards/${form.board}?sheet=${form._id}#${BOARD_TAB.activities}`);
      } catch {
        navigate("/boards");
      }
    } else if (notification.relatedEntity?.type === "altForm") {
      navigate("/boards");
    } else if (
      notification.relatedEntity?.type === "docRequest" ||
      notification.relatedEntity?.type === "docIssue"
    ) {
      // 결재 요청은 결재 보기로, 결과는 발급본 보기로 연다.
      navigate("/docs", {
        state: {
          docTab:
            notification.notificationType === "altFormApprovalRequest"
              ? "appr"
              : "issued",
        },
      });
    } else if (notification.relatedEntity?.type === "alterConversation") {
      openAlterConversation(String(notification.relatedEntity.id));
    } else if (notification.relatedEntity?.type === "altSheetRow") {
      try {
        const { boardId, formId, row } = await AltSheetRowAPI.RAltSheetRow({
          params: { _id: notification.relatedEntity.id },
        });
        const rowId = row?._id || notification.relatedEntity.id;
        navigate(
          altSheetRowNotificationPath({
            boardId: String(boardId),
            formId,
            rowId: String(rowId),
          })
        );
      } catch {
        navigate("/boards");
      }
    }
  };

  return navigateFromNotification;
};

export default useNotificationNavigation;
