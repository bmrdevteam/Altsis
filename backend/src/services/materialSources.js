/**
 * 자료 목록(#2386)의 출처별 조회. 자료를 따로 복사해 두지 않고, 원래 기록에서 읽는다.
 *  - 채팅 파일: ChatFile 중 내가 참여한 방의 것. 보내지 않은 업로드(message 없음)와 지운 메시지의 파일은 뺀다.
 *  - 글 첨부: 내가 읽을 수 있는 글(canUserSeePost)의 파일 첨부.
 * 응답은 여기에 없다. 받은 응답은 활동 화면에서, 내가 낸 응답은 「불러오기」(services/myResponses.js)에서 본다.
 * 출처마다 { items, frontier }를 돌려준다(services/materialPage.js).
 */
import { ChatFile, ChatMessage, Post } from "../models/index.js";
import { signUrlForView } from "../_s3/fileBucket.js";
import { canUserSeePost } from "./boards.js";
import { fileTypeOf } from "./materialFileTypes.js";
import { takeSourcePage } from "./materialPage.js";
import { isPostFileKey } from "./postFileAccess.js";
import { withPostVisibilityFields } from "./postVisibilityFields.js";

const idText = (value) => String(value?._id ?? value ?? "");
const createdAt = (doc) => doc.createdAt;
const EMPTY = Object.freeze({ items: [], frontier: null });

/** 날짜 조건(before보다 오래된 것). */
const olderThan = (before) => (before ? { createdAt: { $lt: before } } : {});
/** 파일 이름 조건(검색어, 파일 유형). 조회 조건과 읽은 뒤 거르기가 같은 목록을 쓴다. */
const nameTests = (...patterns) => patterns.filter(Boolean);
const nameQuery = (tests) => (tests.length ? { $and: tests.map((test) => ({ fileName: test })) } : {});
const nameMatches = (tests, name) => tests.every((test) => test.test(String(name || "")));

/** 작은 그림 주소가 살아 있는 시간. 목록을 열어 둔 채 내려 보는 동안은 버티고, 주소가 퍼져도 곧 못 쓰게 짧게 둔다. */
const THUMBNAIL_SECONDS = 15 * 60;
/**
 * 파일 유형과, 이미지면 목록에 바로 보일 작은 그림 주소.
 * 이미 읽을 수 있다고 판정된 파일에만 붙인다(내려받기 링크와 같은 범위). 파일 키 자체는 따로 싣지 않는다.
 */
const fileLook = (fileName, key) => {
  const fileType = fileTypeOf(fileName);
  return fileType === "image" && key
    ? { fileType, thumbnailUrl: signUrlForView(key, THUMBNAIL_SECONDS) }
    : { fileType };
};

const boardSource = (board, place, title) => ({
  boardId: idText(board),
  boardName: board.name,
  place,
  title: title || "",
});

/** 채팅방 이름: 보드 전체방은 비우고, 1:1은 상대 이름. */
const roomTitle = (room, user) => {
  if (room.type === "direct") {
    const others = (room.participants || []).filter((p) => idText(p.user) !== idText(user._id));
    return others.map((p) => p.userName).filter(Boolean).join(", ");
  }
  return room.isGeneral ? "" : room.name || "";
};

/**
 * 채팅 파일.
 * @param {{ academyId: string, user: Object, rooms: Object[], boardsById: Map<string, Object>, before: Date|null, pattern: RegExp|null, typePattern?: RegExp|null, limit: number }} args
 */
export const loadChatFiles = async ({ academyId, user, rooms, boardsById, before, pattern, typePattern, limit }) => {
  if (!rooms.length) return EMPTY;
  const tests = nameTests(pattern, typePattern);
  const roomsById = new Map(rooms.map((room) => [idText(room), room]));
  const raw = await ChatFile(academyId)
    .find({
      room: { $in: rooms.map((room) => room._id) },
      isDeleted: false,
      message: { $ne: null },
      ...nameQuery(tests),
      ...olderThan(before),
    })
    .sort({ createdAt: -1 })
    .limit(limit + 1)
    .lean();
  const { docs, frontier } = takeSourcePage(raw, limit, createdAt);

  const deleted = docs.length
    ? await ChatMessage(academyId)
        .find({ _id: { $in: docs.map((file) => file.message) }, isDeleted: true })
        .select("_id")
        .lean()
    : [];
  const deletedIds = new Set(deleted.map(idText));

  const items = docs
    .filter((file) => !deletedIds.has(idText(file.message)))
    .map((file) => {
      const room = roomsById.get(idText(file.room));
      const board = room.board ? boardsById.get(idText(room.board)) : null;
      const uploader = (room.participants || []).find((p) => idText(p.user) === idText(file.user));
      return {
        id: `chat:${idText(file)}`,
        kind: "file",
        name: file.fileName,
        ...fileLook(file.fileName, file.key),
        date: file.createdAt,
        size: file.fileSize,
        mimeType: file.mimeType,
        person: uploader?.userName || file.userId,
        mine: idText(file.user) === idText(user._id),
        source: {
          type: "chat",
          roomId: idText(room),
          ...(board ? boardSource(board, "채팅", roomTitle(room, user)) : { place: "채팅", title: roomTitle(room, user) }),
        },
      };
    });
  return { items, frontier };
};

const isFileAttachment = (academyId, attachment) => (attachment?.type ?? "file") === "file" && isPostFileKey(academyId, attachment?.key);

/**
 * 글 첨부 파일.
 * @param {{ academyId: string, user: Object, boards: { board: Object, access: Object }[], before: Date|null, pattern: RegExp|null, typePattern?: RegExp|null, limit: number }} args
 */
export const loadPostFiles = async ({ academyId, user, boards, before, pattern, typePattern, limit }) => {
  if (!boards.length) return EMPTY;
  const tests = nameTests(pattern, typePattern);
  const byBoard = new Map(boards.map((entry) => [idText(entry.board), entry]));
  const raw = await Post(academyId)
    .find({
      board: { $in: boards.map(({ board }) => board._id) },
      isActive: true,
      // 첨부 있는 글만 담은 인덱스(models/Post.js attached_by_board)를 타려면 이 조건이 이 모양으로 있어야 한다.
      "attachments.key": { $type: "string" },
      ...(tests.length ? { attachments: { $elemMatch: { key: { $type: "string" }, ...nameQuery(tests) } } } : {}),
      ...olderThan(before),
    })
    .select(withPostVisibilityFields("title authorName attachments createdAt"))
    .sort({ createdAt: -1 })
    .limit(limit + 1)
    .lean();
  const { docs, frontier } = takeSourcePage(raw, limit, createdAt);

  const items = docs.flatMap((post) => {
    const { board, access } = byBoard.get(idText(post.board));
    if (!canUserSeePost(post, user, access.role)) return [];
    return (post.attachments || []).flatMap((attachment, index) =>
      isFileAttachment(academyId, attachment) && nameMatches(tests, attachment.fileName)
        ? [
            {
              id: `post:${idText(post)}:${index}`,
              kind: "file",
              name: attachment.fileName,
              ...fileLook(attachment.fileName, attachment.key),
              date: post.createdAt,
              size: attachment.fileSize,
              mimeType: attachment.mimeType,
              person: post.authorName,
              mine: false,
              source: { type: "post", postId: idText(post), ...boardSource(board, "문서", post.title) },
            },
          ]
        : []
    );
  });
  return { items, frontier };
};
