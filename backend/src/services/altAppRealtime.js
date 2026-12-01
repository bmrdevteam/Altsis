/**
 * 인증된 웹앱 소켓. 클라이언트가 고른 room이 아니라 서버가 권한을 확인한 room만 연다.
 */
import { getIoAltApp } from "../utils/webSocket.js";
import { loadAppContext, resolvePublicLink } from "./altApps.js";
import { decideAction, readerRoom } from "./altAppPolicy.js";

export { readerRoom };

export function dropPublicSubscribers(academyId, appId) {
  const io = getIoAltApp();
  if (!io || !appId) return;
  io.in(`altapp:${academyId}:${appId}:public`).disconnectSockets(true);
}

export async function dropAppSubscribers(academyId, appId) {
  const io = getIoAltApp();
  if (!io || !appId) return;
  const prefix = `altapp:${academyId}:${appId}:`;
  const sockets = await io.fetchSockets();
  for (const socket of sockets) {
    if ([...socket.rooms].some((room) => String(room).startsWith(prefix))) {
      socket.disconnect(true);
    }
  }
}

export function publishAppChange(academyId, appId, event, record) {
  const io = getIoAltApp();
  if (!io || !record) return;
  const payload = { event, record };
  io.to(`altapp:${academyId}:${appId}:all`).emit("alt-app:change", payload);
  if (record.owner) {
    io.to(`altapp:${academyId}:${appId}:own:${record.owner}`).emit("alt-app:change", payload);
  }
  if (record.ownerKey) {
    io.to(`altapp:${academyId}:${appId}:subject:${record.ownerKey}`).emit("alt-app:change", payload);
  }
  io.to(`altapp:${academyId}:${appId}:public`).emit("alt-app:change", payload);
}

export async function subscribeMember(socket, formId) {
  const user = socket.request?.user;
  if (!user?._id) {
    const error = new Error("로그인이 필요합니다.");
    error.status = 401;
    throw error;
  }
  const context = await loadAppContext(user.academyId, formId, user);
  const select = decideAction({
    template: context.app.policyTemplate,
    role: context.role,
    action: "select",
    writeOpen: true,
    isStaff: context.isStaff,
  });
  if (!select) {
    const error = new Error("권한이 없습니다.");
    error.status = 403;
    throw error;
  }
  const room = readerRoom({
    academyId: user.academyId,
    appId: String(context.app._id),
    userId: String(user._id),
    select,
    isStaff: context.isStaff,
  });
  if (room) socket.join(room);
  return { ok: true, formId: String(context.form._id) };
}

export async function subscribePublic(socket, token) {
  const resolved = await resolvePublicLink(token);
  if (resolved.linkMode !== "read") {
    const error = new Error("이 링크는 실시간 조회를 허용하지 않습니다.");
    error.status = 403;
    throw error;
  }
  socket.join(`altapp:${resolved.academyId}:${resolved.app._id}:public`);
  return { ok: true, formId: String(resolved.form._id) };
}
