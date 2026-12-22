/**
 * 자료 목록(#2386)의 출처별 조회. 자료를 따로 복사해 두지 않고, 원래 기록에서 읽는다.
 *  - 채팅 파일: ChatFile 중 내가 참여한 방의 것. 보내지 않은 업로드(message 없음)와 지운 메시지의 파일은 뺀다.
 *  - 글 첨부: 내가 읽을 수 있는 글(canUserSeePost)의 파일 첨부.
 *  - 내 응답: 내가 낸 활동 응답(AltSheetRow)과 설문 응답(SurveyResponse). 남이 낸 응답은 활동 화면에서 본다.
 *  - Alter 결과물: 내 Alter 대화에서 만든 초안(AlterMessage.draft).
 * 출처마다 { items, frontier }를 돌려준다(services/materialPage.js).
 */
import {
  AltForm,
  AltSheetRow,
  AlterConversation,
  AlterMessage,
  ChatFile,
  ChatMessage,
  Post,
  SurveyResponse,
} from "../models/index.js";
import { isFormMember } from "./altForms.js";
import { canUserSeePost } from "./boards.js";
import { takeSourcePage } from "./materialPage.js";
import { withPostVisibilityFields } from "./postVisibilityFields.js";

const idText = (value) => String(value?._id ?? value ?? "");
const createdAt = (doc) => doc.createdAt;
const EMPTY = Object.freeze({ items: [], frontier: null });

/** 날짜 조건(before보다 오래된 것). */
const olderThan = (before) => (before ? { createdAt: { $lt: before } } : {});
const matches = (pattern, text) => !pattern || pattern.test(String(text || ""));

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
 * @param {{ academyId: string, user: Object, rooms: Object[], boardsById: Map<string, Object>, before: Date|null, pattern: RegExp|null, limit: number }} args
 */
export const loadChatFiles = async ({ academyId, user, rooms, boardsById, before, pattern, limit }) => {
  if (!rooms.length) return EMPTY;
  const roomsById = new Map(rooms.map((room) => [idText(room), room]));
  const raw = await ChatFile(academyId)
    .find({
      room: { $in: rooms.map((room) => room._id) },
      isDeleted: false,
      message: { $ne: null },
      ...(pattern ? { fileName: pattern } : {}),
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

const isFileAttachment = (attachment) => (attachment?.type ?? "file") === "file" && Boolean(attachment?.key);

/**
 * 글 첨부 파일.
 * @param {{ academyId: string, user: Object, boards: { board: Object, access: Object }[], before: Date|null, pattern: RegExp|null, limit: number }} args
 */
export const loadPostFiles = async ({ academyId, user, boards, before, pattern, limit }) => {
  if (!boards.length) return EMPTY;
  const byBoard = new Map(boards.map((entry) => [idText(entry.board), entry]));
  const raw = await Post(academyId)
    .find({
      board: { $in: boards.map(({ board }) => board._id) },
      isActive: true,
      // 첨부 있는 글만 담은 인덱스(models/Post.js attached_by_board)를 타려면 이 조건이 이 모양으로 있어야 한다.
      "attachments.key": { $type: "string" },
      ...(pattern ? { attachments: { $elemMatch: { key: { $type: "string" }, fileName: pattern } } } : {}),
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
      isFileAttachment(attachment) && matches(pattern, attachment.fileName)
        ? [
            {
              id: `post:${idText(post)}:${index}`,
              kind: "file",
              name: attachment.fileName,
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

/**
 * 내가 낸 활동 응답. 지운 양식·비공개 양식·내가 구성원이 아닌 양식의 응답은 뺀다.
 * @param {{ academyId: string, user: Object, boards: { board: Object, access: Object }[], before: Date|null, pattern: RegExp|null, limit: number }} args
 */
export const loadMyFormResponses = async ({ academyId, user, boards, before, pattern, limit }) => {
  if (!boards.length) return EMPTY;
  const byBoard = new Map(boards.map((entry) => [idText(entry.board), entry]));
  const boardIds = boards.map(({ board }) => board._id);
  // 검색은 양식 제목으로 한다. 응답을 읽은 뒤 거르면 한 쪽이 듬성듬성 비므로, 맞는 양식을 먼저 찾아 그 응답만 읽는다.
  const titled = pattern
    ? await AltForm(academyId).find({ board: { $in: boardIds }, title: pattern }).select("_id").lean()
    : null;
  if (titled && !titled.length) return EMPTY;
  const raw = await AltSheetRow(academyId)
    .find({
      board: { $in: boardIds },
      ...(titled ? { form: { $in: titled.map((form) => form._id) } } : {}),
      _respondent: user._id,
      isDraft: { $ne: true },
      isActive: { $ne: false },
      ...olderThan(before),
    })
    .select("form board createdAt")
    .sort({ createdAt: -1 })
    .limit(limit + 1)
    .lean();
  const { docs, frontier } = takeSourcePage(raw, limit, createdAt);
  if (!docs.length) return { items: [], frontier };

  const forms = await AltForm(academyId)
    .find({ _id: { $in: [...new Set(docs.map((row) => idText(row.form)))] }, isActive: true, isDraft: { $ne: true } })
    .select("-fields")
    .lean();
  const formsById = new Map(forms.map((form) => [idText(form), form]));

  const items = docs.flatMap((row) => {
    const form = formsById.get(idText(row.form));
    const { board, access } = byBoard.get(idText(row.board));
    if (!form || !isFormMember(form, board, user, access) || !matches(pattern, form.title)) return [];
    return [
      {
        id: `row:${idText(row)}`,
        kind: "response",
        name: form.title,
        date: row.createdAt,
        person: user.userName,
        mine: false,
        source: { type: "form", formId: idText(form), rowId: idText(row), ...boardSource(board, "활동", "") },
      },
    ];
  });
  return { items, frontier };
};

/**
 * 내가 낸 설문 응답(보드 글의 설문).
 * @param {{ academyId: string, user: Object, boards: { board: Object, access: Object }[], before: Date|null, pattern: RegExp|null, limit: number }} args
 */
export const loadMySurveyResponses = async ({ academyId, user, boards, before, pattern, limit }) => {
  if (!boards.length) return EMPTY;
  const byBoard = new Map(boards.map((entry) => [idText(entry.board), entry]));
  const posts = await Post(academyId)
    .find({ board: { $in: boards.map(({ board }) => board._id) }, isActive: true, "surveys.0": { $exists: true } })
    .select(withPostVisibilityFields("title"))
    .lean();
  const postsById = new Map(
    posts
      .filter((post) => canUserSeePost(post, user, byBoard.get(idText(post.board)).access.role))
      .filter((post) => matches(pattern, post.title))
      .map((post) => [idText(post), post])
  );
  if (!postsById.size) return EMPTY;

  const raw = await SurveyResponse(academyId)
    .find({ post: { $in: [...postsById.keys()] }, respondent: user._id, ...olderThan(before) })
    .select("post createdAt")
    .sort({ createdAt: -1 })
    .limit(limit + 1)
    .lean();
  const { docs, frontier } = takeSourcePage(raw, limit, createdAt);

  const items = docs.map((response) => {
    const post = postsById.get(idText(response.post));
    const { board } = byBoard.get(idText(post.board));
    return {
      id: `survey:${idText(response)}`,
      kind: "response",
      name: post.title,
      date: response.createdAt,
      person: user.userName,
      mine: false,
      source: { type: "post", postId: idText(post), ...boardSource(board, "문서", "") },
    };
  });
  return { items, frontier };
};

/**
 * 내 Alter 대화에서 만든 초안. 대화에 보드가 남지 않아 전체 범위에서만 읽는다.
 * @param {{ academyId: string, user: Object, school: Object|null, before: Date|null, pattern: RegExp|null, limit: number }} args
 */
export const loadAlterResults = async ({ academyId, user, school, before, pattern, limit }) => {
  if (!school) return EMPTY;
  const conversations = await AlterConversation(academyId)
    .find({ user: user._id, school: school._id, isDeleted: { $ne: true } })
    .select("title")
    .lean();
  if (!conversations.length) return EMPTY;
  const byId = new Map(conversations.map((conversation) => [idText(conversation), conversation]));

  // 이름은 초안 제목, 없으면 대화 제목이다. 검색은 읽은 뒤 거르지 않고 조건에 넣어 쪽이 듬성듬성 비지 않게 한다.
  const titledIds = pattern
    ? conversations.filter((conversation) => pattern.test(String(conversation.title || ""))).map((c) => c._id)
    : [];
  const raw = await AlterMessage(academyId)
    .find({
      conversation: { $in: conversations.map((conversation) => conversation._id) },
      role: "assistant",
      isDeleted: { $ne: true },
      // 초안만 담은 인덱스(models/AlterMessage.js draft_by_conversation)를 타려면 이 모양이어야 한다.
      draft: { $type: "object" },
      ...(pattern
        ? { $or: [{ "draft.title": pattern }, { "draft.title": { $in: [null, ""] }, conversation: { $in: titledIds } }] }
        : {}),
      ...olderThan(before),
    })
    .select("conversation draft.title createdAt")
    .sort({ createdAt: -1 })
    .limit(limit + 1)
    .lean();
  const { docs, frontier } = takeSourcePage(raw, limit, createdAt);

  const items = docs.flatMap((message) => {
    const conversation = byId.get(idText(message.conversation));
    const name = message.draft?.title || conversation.title;
    if (!matches(pattern, name)) return [];
    return [
      {
        id: `alter:${idText(message)}`,
        kind: "alter",
        name,
        date: message.createdAt,
        person: "Alter",
        mine: false,
        source: { type: "alter", conversationId: idText(conversation), place: "Alter", title: conversation.title },
      },
    ];
  });
  return { items, frontier };
};
