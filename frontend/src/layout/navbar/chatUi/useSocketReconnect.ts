import { useEffect, useRef } from "react";
import { Socket } from "socket.io-client";

/**
 * 소켓이 끊겼다가 다시 붙을 때(첫 연결은 빼고) onReconnect를 부른다.
 * 서버는 다시 붙은 소켓을 방(room:*)에 넣어 두지 않고, 끊긴 동안 온 이벤트도 다시 보내지 않는다.
 */
export function useSocketReconnect(
  socket: Socket | null | undefined,
  onReconnect: () => void
) {
  const callbackRef = useRef(onReconnect);
  callbackRef.current = onReconnect;

  useEffect(() => {
    if (!socket) return;
    let wasConnected = socket.connected;
    const handleConnect = () => {
      if (wasConnected) callbackRef.current();
      wasConnected = true;
    };
    socket.on("connect", handleConnect);
    return () => {
      socket.off("connect", handleConnect);
    };
  }, [socket]);
}
