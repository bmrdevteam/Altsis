import { Server } from "socket.io";
import { setChatIo } from "./chatIoRef.js";
import passport from "passport";
import { client } from "../_database/redis/index.js";
import {
  getTaskCompleted,
  getTaskRequested,
} from "../controllers/enrollments.js";
import { logger } from "../log/logger.js";
import { ChatRoom } from "../models/index.js";
import { setChatRoomMembershipListener } from "../models/ChatRoom.js";
import { bindArchivePresence } from "../services/archivePresence.js";
import { restoreSessionAccount } from "../services/accountAccess.js";
import { setSessionSocketCloser, setSessionSocketSweeper } from "./sessionSockets.js";
import { guardSocketHandlers } from "./socketHandlerGuard.js";
import { sessionAlive, socketSessionSweepMs, sweepExpiredSockets } from "./socketSessionSweep.js";
import {
  canJoinChatRoom,
  chatRoomMembershipDiff,
  chatRoomTarget,
  chatUserRoom,
  notificationRoom,
  requireSocketUser,
  sessionRoom,
  typingPayload,
} from "./socketAuth.js";

let ioNotification = undefined;
let ioEnrollment = undefined;
let ioChat = undefined;
let ioAltApp = undefined;

const wrapSocketMiddleware = (middleware) => (socket, next) => {
  const response = {
    getHeader() {
      return undefined;
    },
    setHeader() {},
    writeHead() {},
    end() {},
  };
  middleware(socket.request, response, next);
};

const findChatRoom = (academyId, roomId) =>
  ChatRoom(academyId).findById(roomId).select("participants isActive").lean();

/** 세션으로 사용자를 확인한다. 로그인하지 않은 연결은 거절한다. */
const useSessionUser = (io, sessionMiddleware) => {
  if (!sessionMiddleware) return;
  io.use(wrapSocketMiddleware(sessionMiddleware));
  io.use(wrapSocketMiddleware(passport.initialize()));
  io.use(wrapSocketMiddleware(passport.session()));
  io.use(requireSocketUser);
};

let sweepTimer = null;

/** 이 서버에 열린 로그인 소켓. 웹앱의 공개 구독(로그인 없음)은 세션과 상관없어 뺀다. */
const signedInSockets = () =>
  [ioNotification, ioChat, ioAltApp].flatMap((io) =>
    [...(io?.sockets?.sockets?.values() || [])]
      .filter((socket) => socket.request?.user)
      .map((socket) => ({
        sessionId: socket.request.sessionID,
        disconnect: (close) => socket.disconnect(close),
      }))
  );

/** 세션이 끝났거나 계정·학원이 더 접속할 수 없는 소켓을 끊는다. */
const sweepSockets = async (sessionStore) => {
  try {
    const closed = await sweepExpiredSockets(signedInSockets(), (sid) =>
      sessionAlive(sessionStore, sid, restoreSessionAccount)
    );
    if (closed) logger.info(`[WS] closed ${closed} sockets with ended sessions`);
  } catch (err) {
    logger.error(`[WS] session sweep failed: ${err.message}`);
  }
};

const initializeWebSocket = (_server, sessionMiddleware, sessionStore) => {
  /* initialize notification io */
  ioNotification = new Server(_server, {
    path: "/io/notification",
    cors: {
      origin: process.env["URL"].trim(),
      credentials: true,
    },
  });
  guardSocketHandlers(ioNotification, "Notification", logger);

  useSessionUser(ioNotification, sessionMiddleware);

  ioNotification.on("connect", (socket) => {
    logger.info(`[WS:Notification] client connected: ${socket.id}`);
    if (socket.request?.sessionID) socket.join(sessionRoom(socket.request.sessionID));

    // 보낸 academyId, userId는 쓰지 않는다. 세션의 사용자 방에만 들어간다.
    socket.on("listening", () => {
      const room = notificationRoom(socket.request.user);
      socket.join(room);
      logger.info(`[WS:Notification] socket ${socket.id} joined room: ${room}`);
    });

    socket.on("disconnect", (reason) => {
      logger.info(`[WS:Notification] client disconnected: ${socket.id}, reason: ${reason}`);
    });

    socket.on("error", (err) => {
      logger.error(`[WS:Notification] socket error: ${socket.id}, ${err.message}`);
      if (err && err.message === "unauthorized event") {
        socket.disconnect();
      }
    });
  });

  /* initialize enrollment io */
  ioEnrollment = new Server(_server, {
    path: "/io/enrollment",
    cors: {
      origin: process.env["URL"].trim(),
      credentials: true,
    },
  });
  guardSocketHandlers(ioEnrollment, "Enrollment", logger);

  ioEnrollment.on("connect", (socket) => {
    socket.on("requestWaitingOrder", async (data) => {
      socket.emit("responseWaitingOrder", {
        waitingOrder: data.taskIdx - getTaskCompleted(),
        waitingBehind: getTaskRequested() - data.taskIdx,
      });
    });
  });

  /* initialize chat io */
  ioChat = new Server(_server, {
    path: "/io/chat",
    cors: {
      origin: process.env["URL"].trim(),
      credentials: true,
    },
  });
  guardSocketHandlers(ioChat, "Chat", logger);
  setChatIo(ioChat);

  useSessionUser(ioChat, sessionMiddleware);

  ioChat.on("connect", (socket) => {
    const sessionUser = socket.request.user;
    if (socket.request?.sessionID) socket.join(sessionRoom(socket.request.sessionID));
    // 보낸 academyId, userId는 쓰지 않는다. 세션의 사용자 방에만 들어간다.
    socket.on("join", async () => {
      const userRoom = chatUserRoom(sessionUser);
      socket.join(userRoom);

      // Store user mapping in Redis
      try {
        await client.v4.hSet("io/chat/sid-user", socket.id, userRoom);
      } catch (err) {
        logger.error("Redis error on chat join: " + err.message);
      }
    });

    // 결과는 ack로 알린다({ ok }). ack 없이 보내도 동작은 같다.
    socket.on("join_room", async (data, ack) => {
      let ok = false;
      try {
        const room = chatRoomTarget(data);
        ok = Boolean(room) && (await canJoinChatRoom(sessionUser, data.roomId, findChatRoom));
        if (ok) socket.join(room);
      } catch (err) {
        logger.error(`[WS:Chat] join_room check failed: ${err.message}`);
      }
      if (typeof ack === "function") ack({ ok });
    });

    socket.on("leave_room", (data) => {
      const room = chatRoomTarget(data);
      if (room) socket.leave(room);
    });

    socket.on("typing", (data) => {
      // 참여한 방에만 보낸다. 보낸 사람은 세션 값이다.
      const room = chatRoomTarget(data);
      if (!room || !socket.rooms.has(room)) return;
      socket.to(room).emit("user_typing", typingPayload(sessionUser, data));
    });

    bindArchivePresence(ioChat, socket);

    socket.on("disconnect", async () => {
      try {
        await client.v4.hDel("io/chat/sid-user", socket.id);
      } catch (err) {
        logger.error("Redis error on chat disconnect: " + err.message);
      }
    });

    socket.on("error", (err) => {
      if (err && err.message === "unauthorized event") {
        socket.disconnect();
      }
    });
  });

  // 참여자가 바뀌면 그 사람의 열린 채팅 소켓을 방에 넣거나 뺀다(입력 중 표시가 바로 맞게).
  setChatRoomMembershipListener(({ academyId, roomId, before, room }) => {
    const { added, removed } = chatRoomMembershipDiff(before, room);
    const target = `room:${roomId}`;
    for (const userId of added) ioChat.in(chatUserRoom({ academyId, userId })).socketsJoin(target);
    for (const userId of removed) ioChat.in(chatUserRoom({ academyId, userId })).socketsLeave(target);
  });

  setSessionSocketCloser(disconnectSessionSockets);

  // 정기적으로, 그리고 계정이나 학원을 끈 직후(sweepSessionSockets)에 열린 소켓을 다시 본다.
  if (sessionStore && !sweepTimer) {
    setSessionSocketSweeper(() => sweepSockets(sessionStore));
    sweepTimer = setInterval(() => sweepSockets(sessionStore), socketSessionSweepMs());
    sweepTimer.unref?.();
  }

  /* 웹앱 실시간. 세션으로 사용자를 확인하고 서버가 room을 정한다. */
  ioAltApp = new Server(_server, {
    path: "/io/alt-app",
    cors: {
      origin: process.env["URL"].trim(),
      credentials: true,
    },
  });
  guardSocketHandlers(ioAltApp, "AltApp", logger);

  // 공개 구독(subscribePublic)이 있어 로그인 없는 연결도 받는다.
  if (sessionMiddleware) {
    ioAltApp.use(wrapSocketMiddleware(sessionMiddleware));
    ioAltApp.use(wrapSocketMiddleware(passport.initialize()));
    ioAltApp.use(wrapSocketMiddleware(passport.session()));
  }

  ioAltApp.on("connect", (socket) => {
    socket.on("subscribe", async (payload, ack) => {
      try {
        const { subscribeMember } = await import("../services/altAppRealtime.js");
        const result = await subscribeMember(socket, payload?.formId);
        if (typeof ack === "function") ack(result);
      } catch (error) {
        if (typeof ack === "function") {
          ack({ ok: false, message: error.message || "구독할 수 없습니다." });
        }
      }
    });

    socket.on("subscribePublic", async (payload, ack) => {
      try {
        const { subscribePublic } = await import("../services/altAppRealtime.js");
        const result = await subscribePublic(socket, payload?.token);
        if (typeof ack === "function") ack(result);
      } catch (error) {
        if (typeof ack === "function") {
          ack({ ok: false, message: error.message || "구독할 수 없습니다." });
        }
      }
    });
  });
};

/** 로그아웃한 세션의 채팅·알림 소켓을 끊는다. 다른 기기·세션의 소켓은 그대로 둔다. */
const disconnectSessionSockets = (sessionId) => {
  if (!sessionId) return;
  const room = sessionRoom(sessionId);
  for (const io of [ioNotification, ioChat]) {
    if (io) io.in(room).disconnectSockets(true);
  }
};

const getIoNotification = () => ioNotification;
const getIoEnrollment = () => ioEnrollment;
const getIoChat = () => ioChat;
const getIoAltApp = () => ioAltApp;

export {
  initializeWebSocket,
  disconnectSessionSockets,
  getIoNotification,
  getIoEnrollment,
  getIoChat,
  getIoAltApp,
};
