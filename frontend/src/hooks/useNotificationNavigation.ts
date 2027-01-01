import { useAppNavigate } from "hooks/useAppNavigate";
import i18n from "i18n";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import useDocIssueAPI from "hooks/useDocIssueAPI";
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

/** 목록으로 보내기 전에 까닭을 알린다. 지워진 것과 볼 수 없게 된 것은 서버의 답이 여럿이라(보드·글·활동) 한 문장으로 적는다. */
const alertMissing = (err: any) => {
  if ([403, 404].includes(err?.response?.status)) alert(i18n.t("common:notif.gone"));
  else ALERT_ERROR(err);
};

/** 알림의 관련 화면으로 이동한다 (종 메뉴·일정 패널 공용). */
const useNotificationNavigation = () => {
  const navigate = useAppNavigate();
  const { PostAPI, EnrollmentAPI, AltSheetRowAPI, AltFormAPI } = useAPIv2();
  const { RDocRequest } = useDocIssueAPI();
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
      } catch (err) {
        alertMissing(err);
        navigate("/boards");
      }
    } else if (notification.relatedEntity?.type === "enrollment") {
      try {
        const { enrollment } = await EnrollmentAPI.REnrollment({
          params: { _id: notification.relatedEntity.id },
        });
        navigate(`/courses/enrolled/${enrollment._id}`);
      } catch (err) {
        alertMissing(err);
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
      } catch (err) {
        alertMissing(err);
        navigate("/boards");
      }
    } else if (notification.relatedEntity?.type === "altForm") {
      navigate("/boards");
    } else if (
      notification.relatedEntity?.type === "docRequest" ||
      notification.relatedEntity?.type === "docIssue"
    ) {
      // 결재 요청은 결재 보기로, 결과는 그 양식·학생의 발급본 보기로 연다(#2368).
      if (notification.notificationType === "altFormApprovalRequest") {
        navigate("/docs", { state: { docTab: "appr" } });
        return;
      }
      const request =
        notification.relatedEntity.type === "docRequest"
          ? await RDocRequest(notification.relatedEntity.id).catch(() => null)
          : null;
      navigate("/docs", {
        state: {
          docTab: "issued",
          ...(request && { docForm: String(request.form), docStudent: String(request.target.user) }),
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
      } catch (err) {
        alertMissing(err);
        navigate("/boards");
      }
    }
  };

  return navigateFromNotification;
};

export default useNotificationNavigation;
