import i18n from "i18n";
import { useEffect, useRef, useState } from "react";
import Svg from "assets/svg/Svg";
import { useAuth } from "contexts/authContext";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import useNotificationNavigation, {
  isNavigableNotification,
} from "hooks/useNotificationNavigation";
import { TNotificationReceived, TNotificationType } from "types/notification";
import { updateNotificationAppBadge } from "utils/appBadge";
import {
  formatNotificationAge,
  notificationCreatedAt,
} from "utils/notificationFormat";
import {
  emitNotificationsChanged,
  onNotificationsChanged,
} from "utils/notificationEvents";
import { shownNotification } from "utils/notificationText";
import NoticeSuggestion from "components/noticeSuggestion/NoticeSuggestion";
import useNoticeSuggestions from "hooks/useNoticeSuggestions";
import style from "./style.module.scss";

const EVENT_SOURCE = "agendaPanel";
/** 처음에 보여 줄 알림 수 */
const PREVIEW_COUNT = 3;

const ICONS: Partial<Record<TNotificationType, string>> = {
  classInvitation: "menuBook",
  classCancellation: "menuBook",
  classApproval: "menuBook",
  classApprovalCancel: "menuBook",
  scheduleStart: "time",
  newPost: "article",
  reminder: "notification",
  boardInvitation: "users",
  altFormApprovalRequest: "editNote",
  altFormApprovalResult: "checkCircle",
  formDeadline: "time",
};

const toneClass = (type?: TNotificationType) => {
  if (type === "altFormApprovalRequest" || type === "formDeadline") return style.noteIconAlert;
  if (type === "altFormApprovalResult" || type === "classApproval")
    return style.noteIconDone;
  return "";
};

/** 일정 패널: 안 읽은 알림 (누르면 관련 화면으로, ✓로 읽음) */
const AgendaNotifications = () => {
  const { currentUser } = useAuth();
  const { NotificationAPI } = useAPIv2();
  const navigateFromNotification = useNotificationNavigation();
  const [items, setItems] = useState<TNotificationReceived[]>([]);
  /** 다 불러오기 전에는 「새 알림이 없어요」라고 말하지 않는다 */
  const [isLoaded, setIsLoaded] = useState(false);
  const [showAll, setShowAll] = useState(false);

  const { suggestions, start, busyId } = useNoticeSuggestions(items);

  const loadRef = useRef(async () => {});
  loadRef.current = async () => {
    try {
      const { notifications } = await NotificationAPI.RNotifications({
        query: { type: "received", checked: false },
      });
      // 최근 것부터
      setItems(
        [...(notifications as TNotificationReceived[])].sort(
          (a, b) =>
            new Date(notificationCreatedAt(b)).getTime() -
            new Date(notificationCreatedAt(a)).getTime()
        )
      );
      setIsLoaded(true);
    } catch {
      // 종 메뉴가 같은 목록을 불러오며 오류를 알리므로 여기서는 조용히 둔다
    }
  };

  useEffect(() => {
    if (!currentUser?._id) return;
    loadRef.current();
    return onNotificationsChanged(EVENT_SOURCE, () => loadRef.current());
  }, [currentUser?._id]);

  const markChecked = async (id: string) => {
    try {
      await NotificationAPI.UCheckNotification({ params: { _id: id } });
      setItems((prev) => {
        const next = prev.filter((n) => n._id !== id);
        updateNotificationAppBadge(next.length);
        return next;
      });
      emitNotificationsChanged(EVENT_SOURCE);
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  const markAllChecked = async () => {
    try {
      await NotificationAPI.UBulkCheckNotifications();
      setItems([]);
      updateNotificationAppBadge(0);
      emitNotificationsChanged(EVENT_SOURCE);
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  const openNotification = async (notification: TNotificationReceived) => {
    // 이동한 뒤 읽음 — 이동에 실패하면 알림이 남아 있게
    await navigateFromNotification(notification);
    await markChecked(notification._id);
  };

  const visible = showAll ? items : items.slice(0, PREVIEW_COUNT);
  const hiddenCount = items.length - visible.length;

  return (
    <section className={style.card} aria-label={i18n.t("common:cal.noti.title")}>
      <div className={style.cardHead}>
        <h2 className={style.cardTitle}>{i18n.t("common:cal.noti.title")}</h2>
        {items.length > 0 && (
          <span className={style.countBadge}>{items.length}</span>
        )}
        {items.length > 0 && (
          <button
            type="button"
            className={style.cardAction}
            onClick={markAllChecked}
          >
            {i18n.t("common:cal.noti.readAll")}
          </button>
        )}
      </div>
      {items.length === 0 ? (
        isLoaded && <div className={style.empty}>{i18n.t("common:cal.noti.empty")}</div>
      ) : (
        <ul className={style.list}>
          {visible.map((notification) => {
            const navigable = isNavigableNotification(notification);
            const shown = shownNotification(notification);
            const meta = [
              shown.category,
              shown.fromUserName,
              formatNotificationAge(notification),
            ]
              .filter(Boolean)
              .join(" · ");
            const body = (
              <>
                <span
                  className={`${style.noteIcon} ${toneClass(
                    notification.notificationType
                  )}`}
                >
                  <Svg
                    type={
                      (notification.notificationType &&
                        ICONS[notification.notificationType]) ||
                      "notification"
                    }
                    width="16px"
                    height="16px"
                  />
                </span>
                <span className={style.body}>
                  <span className={style.noteTitle}>{shown.title}</span>
                  {!navigable && shown.description && (
                    <span className={style.notePreview}>
                      {shown.description}
                    </span>
                  )}
                  <span className={style.time}>{meta}</span>
                </span>
              </>
            );
            return (
              <li key={notification._id} className={style.noteRow}>
                <div className={style.noteBody}>
                  {navigable ? (
                    <button
                      type="button"
                      className={style.noteMain}
                      onClick={() => openNotification(notification)}
                      title={i18n.t("common:cal.noti.go")}
                    >
                      {body}
                    </button>
                  ) : (
                    <div className={style.noteMain}>{body}</div>
                  )}
                  {suggestions[notification._id] && (
                    <div className={style.noteSuggestion}>
                      <NoticeSuggestion
                        suggestion={suggestions[notification._id]}
                        busy={busyId === notification._id}
                        onStart={() => void start(notification, suggestions[notification._id])}
                      />
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  className={style.noteCheck}
                  onClick={() => markChecked(notification._id)}
                  title={i18n.t("common:cal.noti.read")}
                  aria-label={i18n.t("common:cal.noti.read")}
                >
                  <Svg type="check" width="14px" height="14px" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {(hiddenCount > 0 || (showAll && items.length > PREVIEW_COUNT)) && (
        <button
          type="button"
          className={style.moreBtn}
          onClick={() => setShowAll((v) => !v)}
        >
          {hiddenCount > 0 ? i18n.t(hiddenCount === 1 ? "common:cal.noti.moreOne" : "common:cal.noti.moreMany", { n: hiddenCount }) : i18n.t("common:cal.fold")}
        </button>
      )}
    </section>
  );
};

export default AgendaNotifications;
