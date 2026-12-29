import i18n from "i18n";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useAppNavigate } from "hooks/useAppNavigate";
import style from "./navbar.module.scss";
import _ from "lodash";

// hooks
import { useAuth } from "contexts/authContext";
import { useTheme } from "contexts/themeContext";

// components
import Svg from "assets/svg/Svg";

import audioURL from "assets/audio/notification-a.mp3";
import { TNotificationReceived } from "types/notification";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { updateNotificationAppBadge } from "utils/appBadge";
import { syncNotificationTray } from "utils/pushTray";
import { shownNotification } from "utils/notificationText";
import { useResumeRefresh } from "utils/resumeRefresh";
import { useNotificationSocket } from "./useNotificationSocket";
import NoticeSuggestion from "components/noticeSuggestion/NoticeSuggestion";
import useNoticeSuggestions from "hooks/useNoticeSuggestions";
import useNotificationNavigation, {
  isNavigableNotification,
} from "hooks/useNotificationNavigation";
import { formatNotificationAge } from "utils/notificationFormat";
import {
  emitNotificationsChanged,
  emitRemindersChanged,
  onNotificationsChanged,
} from "utils/notificationEvents";
import NoteBoard from "components/notes/NoteBoard";
import NoteWriteButton from "components/notes/NoteWriteButton";
import EventReminders from "./EventReminders";

/** 알림이 바뀐 것을 일정 패널·메모지와 주고받을 때 쓰는 이름 */
const EVENT_SOURCE = "navbar";

const Notification = () => {
  const { currentUser } = useAuth();
  const isModernStyle = useTheme().designStyle === "modern";
  const { NotificationAPI } = useAPIv2();
  const navigateFromNotification = useNotificationNavigation();

  const navigate = useAppNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const openNotificationHandledRef = useRef<string | null>(null);

  const [notifications, setNotifications] = useState<TNotificationReceived[]>([]);

  const notificationDivRef = useRef<HTMLDivElement>(null);

  const [notificationContentActive, setNotificationContentActive] =
    useState(false);

  const [soundEnabled, setSoundEnabled] = useState(true);

  const { suggestions, start: startSuggestion, busyId } = useNoticeSuggestions(notifications, notificationContentActive);

  // 탭 상태
  const [activeTab, setActiveTab] = useState<"notifications" | "notes">(
    "notifications"
  );

  /** 메모지를 쓰는 중이면 창을 닫거나 탭을 옮겨도 쓰던 것을 남긴다(가리기만 한다). */
  const [isWritingNote, setIsWritingNote] = useState(false);

  // 알림 상세 보기 상태
  const [expandedNotificationId, setExpandedNotificationId] = useState<
    string | null
  >(null);
  const [expandedDescription, setExpandedDescription] = useState<
    string | null
  >(null);
  const [loadingDescription, setLoadingDescription] = useState(false);

  // ref로 관리하여 socket 이벤트 핸들러에서 항상 최신 값/함수 참조
  const audioRef = useRef(new Audio(audioURL));
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  function handleMousedown(e: MouseEvent) {
    if (
      notificationDivRef.current &&
      !notificationDivRef.current.contains(e.target as Node) &&
      // 메모지에 붙인 파일의 미리 보기는 이 창 밖에 그려진다
      !(e.target as Element).closest?.("[data-editor-popup]")
    ) {
      setNotificationContentActive(false);
    }
  }

  const updateNotifications = async () => {
    if (currentUser?._id) {
      try {
        const { notifications } = await NotificationAPI.RNotifications({
          query: { type: "received", checked: false },
        });
        const list = notifications as TNotificationReceived[];
        setNotifications(list);
        updateNotificationAppBadge(list.length);
        // 확인한 알림의 잠금화면 알림을 닫아 휴대폰 아이콘 뱃지도 지운다
        void syncNotificationTray(list);
      } catch (err) {
        ALERT_ERROR(err);
      }
    }
  };

  // socket 이벤트 핸들러에서 항상 최신 함수를 호출하기 위한 ref
  const updateNotificationsRef = useRef(updateNotifications);
  updateNotificationsRef.current = updateNotifications;

  useEffect(() => {
    if (currentUser?._id) {
      updateNotifications();
      // 알림 설정 조회
      NotificationAPI.RNotificationSettings()
        .then(({ settings }) => {
          setSoundEnabled(settings.soundEnabled ?? true);
        })
        .catch(() => {
          // 설정 조회 실패 시 기본값 사용
        });
    }
  }, [currentUser]);

  const refreshAll = () => {
    updateNotificationsRef.current();
    emitNotificationsChanged(EVENT_SOURCE);
    emitRemindersChanged(EVENT_SOURCE);
  };
  useNotificationSocket(currentUser, {
    // 재연결 시 누락된 알림 갱신
    onConnect: refreshAll,
    onListen: () => {
      // 백그라운드 audio.play()는 Android Chrome에 빈 미디어 알림을 만듦
      if (soundEnabledRef.current && document.visibilityState === "visible") {
        audioRef.current.play().catch(() => {
          // 자동 재생 정책에 의해 재생이 차단될 수 있음
        });
      }
      refreshAll();
    },
    // 다른 기기에서 알림을 확인하면 목록·뱃지를 다시 맞춘다
    onChecked: () => {
      updateNotificationsRef.current();
      emitNotificationsChanged(EVENT_SOURCE);
    },
  });

  // 앱으로 돌아오면 자는 동안 놓친 알림을 다시 불러온다
  useResumeRefresh(() => {
    updateNotificationsRef.current();
    emitRemindersChanged(EVENT_SOURCE);
  });

  // 일정 패널에서 읽으면 여기도 다시 불러온다
  useEffect(
    () => onNotificationsChanged(EVENT_SOURCE, () => updateNotificationsRef.current()),
    []
  );

  useEffect(() => {
    document.addEventListener("mousedown", handleMousedown);
    return () => {
      document.removeEventListener("mousedown", handleMousedown);
    };
  }, []);

  // 드롭다운 열릴 때 또는 탭 전환 시 데이터 로드
  useEffect(() => {
    if (notificationContentActive && activeTab === "notifications") updateNotifications();
  }, [notificationContentActive, activeTab]);

  const markNotificationChecked = async (notificationId: string) => {
    try {
      await NotificationAPI.UCheckNotification({
        params: { _id: notificationId },
      });
      setNotifications((prev) => {
        const next = prev.filter((n) => n._id !== notificationId);
        updateNotificationAppBadge(next.length);
        return next;
      });
      emitNotificationsChanged(EVENT_SOURCE);
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  // Web Push 클릭 → ?openNotification= 딥링크
  useEffect(() => {
    const openId = searchParams.get("openNotification");
    if (!openId || !currentUser?._id) return;
    if (openNotificationHandledRef.current === openId) return;
    openNotificationHandledRef.current = openId;

    let cancelled = false;
    (async () => {
      try {
        const { notification } = await NotificationAPI.RNotification({
          params: { _id: openId },
        });
        if (cancelled || !notification) return;

        const next = new URLSearchParams(searchParams);
        next.delete("openNotification");
        setSearchParams(next, { replace: true });

        if (isNavigableNotification(notification as TNotificationReceived)) {
          await navigateFromNotification(
            notification as TNotificationReceived
          );
          await markNotificationChecked(openId);
        } else {
          setNotificationContentActive(true);
          setActiveTab("notifications");
        }
      } catch {
        const next = new URLSearchParams(searchParams);
        next.delete("openNotification");
        setSearchParams(next, { replace: true });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [searchParams, currentUser?._id]);

  const handleNotificationClick = async (
    notification: TNotificationReceived
  ) => {
    // navigable 알림: 이동 후 확인(삭제) — 이동 실패 시 알림이 사라지지 않도록
    if (isNavigableNotification(notification)) {
      setNotificationContentActive(false);
      await navigateFromNotification(notification);
      await markNotificationChecked(notification._id);
      return;
    }

    // non-navigable 알림: 인라인 상세 보기 토글
    if (expandedNotificationId === notification._id) {
      setExpandedNotificationId(null);
      setExpandedDescription(null);
    } else {
      setExpandedNotificationId(notification._id);
      setExpandedDescription(null);
      setLoadingDescription(true);
      try {
        const { notification: full } = await NotificationAPI.RNotification({
          params: { _id: notification._id },
        });
        setExpandedDescription(shownNotification(full as TNotificationReceived).description || null);
      } catch {
        setExpandedDescription(null);
      } finally {
        setLoadingDescription(false);
      }
    }
  };

  const handleCheckNotification = async (
    e: React.MouseEvent,
    notification: TNotificationReceived
  ) => {
    e.stopPropagation();
    try {
      await NotificationAPI.UCheckNotification({
        params: { _id: notification._id },
      });
      setNotifications((prev) => {
        const next = prev.filter((n) => n._id !== notification._id);
        updateNotificationAppBadge(next.length);
        return next;
      });
      emitNotificationsChanged(EVENT_SOURCE);
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  const notificationItems = () => {
    return notifications.map(
      (notification: TNotificationReceived, idx: number) => {
        const isExpanded = expandedNotificationId === notification._id;
        const navigable = isNavigableNotification(notification);
        const shown = shownNotification(notification);
        return (
          <div
            key={`notificationItem-${idx}`}
            className={`${style.item} ${isExpanded ? style.itemExpanded : ""}`}
            onClick={() => handleNotificationClick(notification)}
          >
            <div className={style.itemHeader}>
              <div className={style.description}>
                {shown.category && (
                  <span className={style.type}>
                    {isModernStyle ? shown.category : `[${shown.category}]`}
                  </span>
                )}
                {shown.title}
                {shown.description && (
                  <div className={style.preview}>{shown.description}</div>
                )}
              </div>
              <div className={style.time}>
                {formatNotificationAge(notification)}
              </div>
              {!navigable && (
                <div className={style.expandIndicator}>
                  <Svg
                    type={isExpanded ? "chevronUp" : "chevronDown"}
                    width="12px"
                    height="12px"
                  />
                </div>
              )}
              <div
                onClick={(e) => handleCheckNotification(e, notification)}
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  padding: "2px",
                  cursor: "pointer",
                  color: "gray",
                  flexShrink: 0,
                }}
                title={i18n.t("common:notif.confirm")}
              >
                <Svg type="check" width="14px" height="14px" />
              </div>
            </div>
            {suggestions[notification._id] && (
              <div className={style.suggestion}>
                <NoticeSuggestion
                  suggestion={suggestions[notification._id]}
                  busy={busyId === notification._id}
                  onStart={() => {
                    void startSuggestion(notification, suggestions[notification._id]).then(() => setNotificationContentActive(false));
                  }}
                />
              </div>
            )}
            {isExpanded && (
              <div className={style.notificationDetail}>
                {loadingDescription ? (
                  <div className={style.notificationDetailLoading}>
                    {i18n.t("common:notif.loading")}
                  </div>
                ) : expandedDescription ? (
                  <div className={style.notificationDetailContent}>
                    {expandedDescription}
                  </div>
                ) : (
                  <div className={style.notificationDetailEmpty}>
                    {i18n.t("common:notif.noDetail")}
                  </div>
                )}
                {shown.fromUserName && (
                  <div className={style.notificationDetailMeta}>
                    {i18n.t("common:notif.from", { name: shown.fromUserName })}
                  </div>
                )}
              </div>
            )}
          </div>
        );
      }
    );
  };

  return (
    <div className={style.notification} ref={notificationDivRef}>
      <div
        className={`${style.icon} ${notifications.length > 0 && style.active}`}
        onClick={() => {
          setNotificationContentActive((prev) => !prev);
        }}
        data-count={notifications.length > 0 ? notifications.length : ""}
      >
        <Svg type="notification" width="20px" height="20px" />
      </div>

      {(notificationContentActive || isWritingNote) && (
        <div className={style.contents} style={notificationContentActive ? undefined : { display: "none" }}>
          {/* 탭 헤더 */}
          <div className={style.tabs}>
            <div
              className={`${style.tab} ${
                activeTab === "notifications" ? style.activeTab : ""
              }`}
              onClick={() => setActiveTab("notifications")}
            >
              {i18n.t("common:notif.tab")}
              {notifications.length > 0 && ` (${notifications.length})`}
            </div>
            <div
              className={`${style.tab} ${
                activeTab === "notes" ? style.activeTab : ""
              }`}
              onClick={() => setActiveTab("notes")}
            >
              {i18n.t("common:note.title")}
            </div>
          </div>

          {/* 알림 탭 */}
          {activeTab === "notifications" && (
            <>
              {notifications.length > 0 && (
                <div className={style.tabActions}>
                  <div
                    onClick={async () => {
                      try {
                        await NotificationAPI.UBulkCheckNotifications();
                        setNotifications([]);
                        updateNotificationAppBadge(0);
                        emitNotificationsChanged(EVENT_SOURCE);
                      } catch (err) {
                        ALERT_ERROR(err);
                      }
                    }}
                    className={style.tabActionBtn}
                    title={i18n.t("common:notif.confirmAll")}
                  >
                    <Svg type="check" width="14px" height="14px" />
                    {i18n.t("common:notif.confirmAll")}
                  </div>
                </div>
              )}
              <div className={style.item_box}>
                {notificationItems()}
                {notifications.length === 0 && (
                  <div className={style.emptyState}>{i18n.t("common:notif.none")}</div>
                )}
              </div>
            </>
          )}

          {/* 메모 탭 */}
          {(activeTab === "notes" || isWritingNote) && (
            <div className={style.item_box} style={activeTab === "notes" ? undefined : { display: "none" }}>
              <NoteBoard
                source="noteMenu"
                onWriting={setIsWritingNote}
                head={(write) => (
                  <>
                    <div className={style.noteActions}>
                      <button
                        type="button"
                        className={style.noteAll}
                        onClick={() => {
                          setNotificationContentActive(false);
                          navigate("/notifications");
                        }}
                      >
                        {i18n.t("common:note.all")}
                      </button>
                      <NoteWriteButton onClick={write} />
                    </div>
                    <EventReminders
                      onOpen={() => {
                        setNotificationContentActive(false);
                        navigate("/");
                      }}
                    />
                  </>
                )}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default Notification;
