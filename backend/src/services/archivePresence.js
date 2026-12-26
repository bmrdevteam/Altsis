/**
 * 기록 화면을 함께 쓰는 사람: 누가 같은 항목을 열어 두었고 어느 칸을 고치는지, 누가 방금 저장했는지 알린다.
 *
 * 막지 않는다. 여러 선생님이 함께 쓰는 것은 기능이고, 같은 칸이 겹치면 저장할 때 archiveMerge가 고르게 한다.
 * 채팅 소켓(/io/chat)을 쓴다. 사용자는 세션 값이고, 기록 내용은 보내지 않는다(칸의 자리만). 저장 소식을 받은 화면은
 * 자기 권한으로 그 학생 기록을 다시 읽는다.
 * 상태는 이 서버의 소켓에 있다. 끊기면 사라지고 DB에는 남지 않는다.
 */

import { logger } from "../log/logger.js";
import { Registration } from "../models/Registration.js";
import { School } from "../models/School.js";
import { archiveTeacherAccess, managerCanUseArchive } from "../utils/archiveAccessLevels.js";
import { getChatIo } from "../utils/chatIoRef.js";
import { isSchoolManager } from "../utils/schoolManager.js";

const ID = /^[a-f0-9]{24}$/i;
const TEXT_MAX = 200;
const text = (value) => (typeof value === "string" ? value.slice(0, TEXT_MAX) : "");

export const archiveRoom = (academyId, school, label) => `archive:${academyId}:${school}:${label}`;

/** 교사·관리자로서 이 항목을 볼 수 있는 사람만 들어온다. 학생·학부모 화면에는 누가 고치는지 보이지 않는다. */
export const canJoinArchive = async (user, schoolId, label) => {
  if (!ID.test(text(schoolId)) || !text(label)) return false;
  const school = await School(user.academyId).findById(schoolId).select("formArchive").lean();
  const item = school?.formArchive?.find((one) => one.label === label);
  if (!item) return false;
  if (isSchoolManager(user, schoolId) && managerCanUseArchive(item)) return true;
  return (
    Boolean(archiveTeacherAccess(item).scope) &&
    Boolean(await Registration(user.academyId).exists({ school: schoolId, user: user._id, role: "teacher" }))
  );
};

/** 고치는 칸의 자리. 모양이 다르면 null(보고만 있음) */
export const cellOf = (data) =>
  data && ID.test(text(data.archive)) && text(data.field) ? { archive: data.archive, rowId: text(data.rowId), field: text(data.field) } : null;

const peopleIn = (io, room) =>
  [...(io.sockets.adapter.rooms.get(room) ?? [])]
    .map((id) => io.sockets.sockets.get(id))
    .filter((socket) => socket?.data?.archive?.room === room)
    .map((socket) => ({
      userId: String(socket.request.user._id),
      userName: socket.request.user.userName || "",
      cell: socket.data.archive.cell,
    }));

const tell = (io, room) => io.to(room).emit("archive_people", { people: peopleIn(io, room) });

/** 채팅 소켓 하나에 기록 화면 사건을 붙인다. 소켓 하나는 항목 하나만 연다. */
export const bindArchivePresence = (io, socket) => {
  const leave = () => {
    const room = socket.data.archive?.room;
    if (!room) return;
    socket.data.archive = undefined;
    socket.leave(room);
    tell(io, room);
  };

  socket.on("archive_join", async (data, ack) => {
    leave();
    let ok = false;
    try {
      const user = socket.request.user;
      ok = await canJoinArchive(user, data?.school, data?.label);
      if (ok && socket.connected) {
        const room = archiveRoom(user.academyId, data.school, data.label);
        socket.data.archive = { room, cell: null };
        socket.join(room);
        tell(io, room);
      }
    } catch (err) {
      logger.error(`[WS:Archive] join check failed: ${err.message}`);
    }
    if (typeof ack === "function") ack({ ok });
  });

  socket.on("archive_cell", (data) => {
    const mine = socket.data.archive;
    if (!mine) return;
    mine.cell = cellOf(data);
    tell(io, mine.room);
  });

  socket.on("archive_leave", leave);
  socket.on("disconnect", () => {
    const room = socket.data.archive?.room;
    if (room) tell(io, room);
  });
};

/** 저장이 끝났다고 같은 항목을 연 화면에 알린다. 어느 학생 기록인지만 보낸다. */
export const announceArchiveSaved = ({ user, school, label, archive }) => {
  getChatIo()
    ?.to(archiveRoom(user.academyId, school, label))
    .emit("archive_saved", { archive: String(archive), userId: String(user._id) });
};
