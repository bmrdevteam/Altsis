/**
 * 소켓 사건 처리기에서 난 예외를 한 곳(처리기를 붙이는 자리)에서 받는다.
 *
 * Socket.IO는 사건을 다음 틱에 처리기로 넘겨, 처리기가 동기로 던지면 받아 줄 쪽이 없다.
 * 처리기마다 try/catch를 붙이는 대신 socket.on에서 감싼다(HTTP의 asyncRouteErrors와 같은 자리).
 * 받은 예외는 그 사건 하나만 버리고 기록한다. 연결은 그대로 둔다.
 */

const reasonText = (reason) => (reason instanceof Error ? reason.stack || reason.message : String(reason));

/**
 * io에 붙는 모든 소켓의 처리기를 감싼다. 다른 io.use와 처리기보다 먼저 부른다.
 * @param {{ use: Function }} io
 * @param {string} name 기록에 남길 이름
 * @param {{ error: (msg: string) => void }} logger
 */
export const guardSocketHandlers = (io, name, logger) => {
  io.use((socket, next) => {
    const attach = socket.on.bind(socket);
    socket.on = (event, handler) => {
      const report = (reason) => logger.error(`[WS:${name}] ${String(event)} handler failed: ${reasonText(reason)}`);
      const guarded = (...args) => {
        try {
          const returned = handler.apply(socket, args);
          if (typeof returned?.then === "function") returned.then(undefined, report);
        } catch (err) {
          report(err);
        }
      };
      // once·off가 원래 처리기로 찾아 뗄 수 있게 한다(Node EventEmitter의 약속).
      guarded.listener = handler;
      attach(event, guarded);
      return socket;
    };
    next();
  });
};
