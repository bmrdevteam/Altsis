import { useEffect, useRef } from "react";
import { io } from "socket.io-client";

type TUser = { academyId?: string; userId?: string } | null | undefined;

type THandlers = {
  /** 처음 붙을 때와 다시 붙을 때 (끊긴 동안 놓친 알림을 다시 불러온다) */
  onConnect: () => void;
  /** 새 알림이 왔을 때 */
  onListen: () => void;
  /** 같은 사용자의 다른 기기에서 알림을 확인했을 때 */
  onChecked: () => void;
};

/** 상단바 알림 소켓(/io/notification). 핸들러는 늘 최신 것을 부른다. */
export function useNotificationSocket(user: TUser, handlers: THandlers) {
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  useEffect(() => {
    // currentUser가 로드되지 않았으면 소켓 연결하지 않음
    if (!user?.academyId || !user?.userId) return;

    const socket = io(`${process.env.REACT_APP_SERVER_URL}`, {
      path: "/io/notification",
      withCredentials: true,
    });
    socket.on("connect", () => {
      socket.emit("listening", {
        academyId: user.academyId,
        userId: user.userId,
      });
      handlersRef.current.onConnect();
    });
    socket.on("connect_error", (err) => {
      console.error("[Notification] Socket connection error:", err.message);
    });
    socket.on("listen", () => handlersRef.current.onListen());
    socket.on("checked", () => handlersRef.current.onChecked());

    return () => {
      socket.close();
    };
  }, [user?.academyId, user?.userId]);
}
