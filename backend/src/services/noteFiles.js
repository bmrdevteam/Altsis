/**
 * 메모지에 붙인 파일. 저장소를 따로 두지 않고 본인의 드라이브(「메모」 폴더)에 둔다: 용량·휴지통·권한이 드라이브와 같다.
 * 메모지에는 드라이브 항목의 id만 있다.
 */
import { logger } from "../log/logger.js";
import { Academy, DriveItem } from "../models/index.js";
import { MY_SPACE, idText, isId, openSpace } from "./drive/access.js";
import { DriveError } from "./drive/limits.js";
import { spaceQuery } from "./drive/place.js";
import { viewItem } from "./drive/read.js";
import { trashItem } from "./drive/trash.js";
import { pathsOf } from "./drive/tree.js";
import { driveUsable } from "./drive/usable.js";

export const NOTE_FILES_MAX = 10;

/** 내 드라이브만 다루므로 보드·채팅은 보지 않는다. */
const contextOf = ({ academyId, user }) => ({ academyId, user, features: { board: false, chat: false } });

/** 내 드라이브. 학부모 전용 계정처럼 없으면 null */
const mine = async (ctx) => {
  try {
    return await openSpace(contextOf(ctx), MY_SPACE);
  } catch (err) {
    if (err instanceof DriveError) return null;
    throw err;
  }
};

/**
 * 붙일 파일의 id를 저장할 값으로 바꾼다. 이미 붙어 있던 것은 처음 값을 둔다.
 * @param {{ academyId: string, user: object }} ctx
 * @param {unknown} ids
 * @param {{ item: ObjectId, folder: ObjectId|null }[]} [before] 지금 붙어 있는 것
 * @returns {Promise<object[]|null>} 모양이 틀리거나 내 드라이브에 없는 것이 있으면 null
 */
export const toNoteFiles = async (ctx, ids, before = []) => {
  if (!Array.isArray(ids) || ids.length > NOTE_FILES_MAX || !ids.every(isId)) return null;
  const wanted = [...new Set(ids.map((id) => id.toLowerCase()))];
  const held = new Map(before.map((file) => [idText(file.item), file]));
  const added = wanted.filter((id) => !held.has(id));
  if (added.length) {
    const space = await mine(ctx);
    if (!space) return null;
    const rows = await DriveItem(ctx.academyId)
      .find({ _id: { $in: added }, ...spaceQuery(space), kind: "file", live: true })
      .select("parentId")
      .lean();
    if (rows.length !== added.length) return null;
    rows.forEach((row) => held.set(idText(row), { item: row._id, folder: row.parentId }));
  }
  return wanted.map((id) => held.get(id));
};

/**
 * 메모지들에 붙은 파일을 화면의 모양으로. 드라이브에서 버렸거나 드라이브가 꺼진 학원이면 들지 않는다.
 * @returns {Promise<Map<string, object>>} 항목 id → 드라이브 항목
 */
export const readNoteFiles = async (ctx, entries) => {
  const ids = [...new Set(entries.map((file) => idText(file.item)))];
  if (!ids.length || !driveUsable(await Academy.findOne({ academyId: ctx.academyId }))) return new Map();
  const space = await mine(ctx);
  if (!space) return new Map();
  const rows = await DriveItem(ctx.academyId).find({ _id: { $in: ids }, ...spaceQuery(space), live: true }).lean();
  const paths = await pathsOf(ctx.academyId, rows);
  return new Map(rows.filter((row) => paths.has(idText(row))).map((row) => [idText(row), viewItem(row, space, ctx.user)]));
};

/**
 * 메모지에서 뗀 파일을 휴지통에 넣는다. 붙일 때의 폴더에 아직 있는 것만: 다른 폴더로 옮겨 둔 것은 따로 쓰는 파일이다.
 * 이미 메모지를 고치거나 지운 뒤에 부르므로 실패해도 던지지 않는다(파일은 드라이브에 보이게 남는다).
 */
export const trashNoteFiles = async ({ academyId, user }, files) => {
  for (const { item, folder } of files || []) {
    if (!folder) continue;
    try {
      const inPlace = await DriveItem(academyId).exists({ _id: item, parentId: folder, live: true });
      if (inPlace) await trashItem(contextOf({ academyId, user }), idText(item));
    } catch (err) {
      logger.error(`note file ${idText(item)}: ${err.message}`);
    }
  }
};
