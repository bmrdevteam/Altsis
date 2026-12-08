import { useEffect, useRef, useState } from "react";
import { useAuth } from "contexts/authContext";
import useAPIv2 from "hooks/useAPIv2";
import { onNotificationsChanged } from "utils/notificationEvents";

const EVENT_SOURCE = "unreadCount";

/** 안 읽은 받은 알림 수. enabled일 때만 불러오고, 알림이 바뀌면 다시 센다. */
const useUnreadNotificationCount = (enabled: boolean) => {
  const { currentUser } = useAuth();
  const { NotificationAPI } = useAPIv2();
  const [count, setCount] = useState(0);

  const loadRef = useRef(async () => {});
  loadRef.current = async () => {
    try {
      const { notifications } = await NotificationAPI.RNotifications({
        query: { type: "received", checked: false },
      });
      setCount(notifications.length);
    } catch {
      // 숫자만 보여 주는 곳이라 실패하면 그대로 둔다
    }
  };

  useEffect(() => {
    if (!enabled || !currentUser?._id) return;
    loadRef.current();
    return onNotificationsChanged(EVENT_SOURCE, () => loadRef.current());
  }, [enabled, currentUser?._id]);

  return count;
};

export default useUnreadNotificationCount;
