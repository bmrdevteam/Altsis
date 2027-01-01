/** 자료를 읽는 일: 자리, 폴더 안, 항목 하나, 휴지통, 이름과 내용으로 찾기. S3 키는 어느 응답에도 싣지 않는다. */
import mongoose from "mongoose";
import { isViewable } from "../../_s3/driveFiles.js";
import { DriveItem, DriveVersion } from "../../models/index.js";
import { getBoardMembers } from "../boards.js";
import { fileTypeOf } from "../materialFileTypes.js";
import { MY_SPACE, idText, listSpaces, openFolder, openItem, openSpace, rightsOn } from "./access.js";
import { DRIVE_LIMITS, DriveError, invalid } from "./limits.js";
import { nameKeyOf } from "./names.js";
import { spaceQuery } from "./place.js";
import { limitBytes, usedBytes } from "./quota.js";
import { pathsOf } from "./tree.js";

const SORTS = Object.freeze({ name: "nameKey", modified: "modifiedAt", size: "size" });
/** 찾은 것 가운데 휴지통 폴더 안의 것을 빼고도 한 쪽이 차도록 넉넉히 읽는 배수 */
const SEARCH_SPARE = 4;
const TRASH_ROWS = 200;

const refOf = (space) => (space.type === "user" ? MY_SPACE : space.id);

export const viewSpace = (space) => ({ id: refOf(space), type: space.type, name: space.name, canWrite: space.canWrite, canManage: space.canManage, ...(space.board ? { color: space.board.coverColor || "" } : {}) });

/** 화면이 받는 항목. can은 그 사람이 할 수 있는 일이다. */
export const viewItem = (item, space, user) => {
  const { change, edit } = rightsOn(space, item, user);
  return {
    id: idText(item),
    space: refOf(space),
    parent: item.parentId ? idText(item.parentId) : null,
    kind: item.kind,
    name: item.name,
    ...(item.kind === "file"
      ? {
          ext: item.ext,
          fileType: fileTypeOf(item.name),
          size: item.size,
          viewable: isViewable(item.ext),
          version: idText(item.versionId),
          coEdit: Boolean(item.coEdit),
          thumb: Boolean(item.thumbOf) && idText(item.thumbOf) === idText(item.versionId),
        }
      : {}),
    createdAt: item.createdAt,
    createdByName: item.createdByName,
    modifiedAt: item.modifiedAt,
    modifiedByName: item.modifiedByName,
    can: { change, edit },
  };
};

export const readSpaces = async (ctx, { school, season }) => {
  const { me, boards } = await listSpaces(ctx, { schoolId: school, seasonId: season });
  return { me: me && viewSpace(me), boards: boards.map(viewSpace) };
};

/** 자리 하나의 숫자: 사용량과 한도, 보드면 보는 사람 수. */
export const readSpace = async (ctx, ref, { season }) => {
  const space = await openSpace(ctx, ref);
  const [used, limit, members] = await Promise.all([
    usedBytes(ctx.academyId, space),
    limitBytes(ctx.academyId, space, ctx.user),
    space.board ? getBoardMembers(ctx.academyId, space.board, space.board.scope === "season" ? space.board.season : season) : null,
  ]);
  return { ...viewSpace(space), used, limit, readers: members ? members.length : null };
};

const cursorOf = (item, field) => Buffer.from(JSON.stringify([item.rank, item[field], idText(item)])).toString("base64url");

/** 앞 쪽의 마지막 항목 다음부터. 정렬 값이 같은 것끼리는 _id로 순서를 정한다. */
const after = (cursor, field, direction) => {
  if (!cursor) return {};
  try {
    const [rank, raw, id] = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
    const value = field === "modifiedAt" ? new Date(raw) : raw;
    const wanted = { nameKey: "string", size: "number" }[field];
    if (![0, 1].includes(rank) || (wanted ? typeof value !== wanted : Number.isNaN(value.getTime()))) throw new Error("cursor");
    const past = direction === 1 ? "$gt" : "$lt";
    return {
      $or: [
        { rank: { $gt: rank } },
        { rank, [field]: { [past]: value } },
        { rank, [field]: value, _id: { $gt: new mongoose.Types.ObjectId(id) } },
      ],
    };
  } catch {
    throw invalid("cursor");
  }
};

/** 폴더마다 바로 안에 든 수. */
const countInside = async (academyId, folders) => {
  if (!folders.length) return new Map();
  const rows = await DriveItem(academyId).aggregate([
    { $match: { parentId: { $in: folders.map((folder) => folder._id) }, live: true } },
    { $group: { _id: "$parentId", count: { $sum: 1 } } },
  ]);
  return new Map(rows.map((row) => [idText(row._id), row.count]));
};

/** 폴더 안 한 쪽. 폴더가 먼저다. */
export const readFolder = async (ctx, { space: ref, parent, sort = "modified", order, cursor }) => {
  const field = Object.hasOwn(SORTS, sort) ? SORTS[sort] : null;
  if (!field) throw invalid("sort");
  const direction = (order || (sort === "name" ? "asc" : "desc")) === "asc" ? 1 : -1;
  const space = await openSpace(ctx, ref);
  const folder = await openFolder(ctx, space, parent);
  const rows = await DriveItem(ctx.academyId)
    .find({ ...spaceQuery(space), parentId: folder.id, live: true, ...after(cursor, field, direction) })
    .sort({ rank: 1, [field]: direction, _id: 1 })
    .limit(DRIVE_LIMITS.pageSize + 1)
    .lean();
  const page = rows.slice(0, DRIVE_LIMITS.pageSize);
  const inside = await countInside(ctx.academyId, page.filter((item) => item.kind === "folder"));
  return {
    space: viewSpace(space),
    path: folder.path,
    items: page.map((item) => ({
      ...viewItem(item, space, ctx.user),
      ...(item.kind === "folder" ? { count: inside.get(idText(item)) ?? 0 } : {}),
    })),
    nextCursor: rows.length > page.length ? cursorOf(page[page.length - 1], field) : null,
  };
};

export const readItem = async (ctx, id) => {
  const { item, space, path } = await openItem(ctx, id);
  const [versions] = await DriveVersion(ctx.academyId).aggregate([
    { $match: { itemId: item._id, pending: false } },
    { $group: { _id: null, count: { $sum: 1 }, bytes: { $sum: "$size" } } },
  ]);
  return {
    space: viewSpace(space),
    path,
    item: { ...viewItem(item, space, ctx.user), versions: versions?.count ?? 0, totalBytes: versions?.bytes ?? 0 },
  };
};

/** 이 학교 화면에서 볼 수 있는 모든 자리를 id로. */
const spacesById = async (ctx, query) => {
  const { me, boards } = await listSpaces(ctx, { schoolId: query.school, seasonId: query.season });
  return new Map([...(me ? [me] : []), ...boards].map((space) => [space.id, space]));
};
const inSpaces = (spaces) => ({ $or: spaces.map(spaceQuery) });

const SNIPPET = Object.freeze({ before: 24, after: 60 });
/** 찾은 말 앞뒤의 글. */
const snippetOf = (text, pattern) => {
  const at = text.search(pattern);
  if (at < 0) return null;
  const from = Math.max(0, at - SNIPPET.before);
  const to = at + SNIPPET.after;
  return `${from ? "…" : ""}${text.slice(from, to).trim()}${to < text.length ? "…" : ""}`;
};

/** 이름이 아니라 내용에서 찾은 것의, 찾은 곳 둘레의 글. 뽑은 글은 길어서 보일 것만 읽는다. */
const snippetsOf = async (academyId, items, pattern) => {
  if (!items.length) return new Map();
  const rows = await DriveItem(academyId).find({ _id: { $in: items.map(({ _id }) => _id) } }).select("text").lean();
  return new Map(rows.map((row) => [idText(row), snippetOf(row.text ?? "", pattern)]));
};

/** 이름과 내용으로 찾는다. space를 주면 그 자리만, 없으면 볼 수 있는 모든 자리. */
export const searchItems = async (ctx, query) => {
  const key = nameKeyOf(query.q).slice(0, DRIVE_LIMITS.nameLength);
  if (!key) throw invalid("q");
  let spaces;
  if (query.space) {
    const space = await openSpace(ctx, query.space);
    spaces = new Map([[space.id, space]]);
  } else spaces = await spacesById(ctx, query);
  if (!spaces.size) return { items: [], more: false };
  const pattern = new RegExp(key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
  const rows = await DriveItem(ctx.academyId)
    .find({ $and: [inSpaces([...spaces.values()]), { $or: [{ nameKey: pattern }, { text: pattern }] }], live: true })
    .sort({ modifiedAt: -1, _id: 1 })
    .limit(DRIVE_LIMITS.searchResults * SEARCH_SPARE)
    .lean();
  const paths = await pathsOf(ctx.academyId, rows);
  const found = rows.filter((item) => paths.has(idText(item)));
  const shown = found.slice(0, DRIVE_LIMITS.searchResults);
  const snippets = await snippetsOf(ctx.academyId, shown.filter((item) => !pattern.test(item.nameKey)), pattern);
  return {
    items: shown.map((item) => {
      const space = spaces.get(idText(item.spaceId));
      const snippet = snippets.get(idText(item));
      return { ...viewItem(item, space, ctx.user), spaceName: space.name, path: paths.get(idText(item)), ...(snippet ? { snippet } : {}) };
    }),
    more: found.length > DRIVE_LIMITS.searchResults || rows.length === DRIVE_LIMITS.searchResults * SEARCH_SPARE,
  };
};

/**
 * 보드 목록에는 없지만 내가 버린 것이 있는 보드. 학교 관리자는 구성원이 아닌 보드도 주소로 열어 고칠 수 있어,
 * 목록의 보드만 보면 버린 것을 되돌릴 곳이 없다.
 */
const boardsWithMyTrash = async (ctx, listed) => {
  const ids = await DriveItem(ctx.academyId).distinct("spaceId", { spaceType: "board", trashedBy: ctx.user._id, live: false, purging: { $ne: true } });
  const found = await Promise.all(
    ids.map(idText).filter((id) => !listed.has(id)).map((id) =>
      openSpace(ctx, id).catch((err) => {
        if (err instanceof DriveError) return null;
        throw err;
      })
    )
  );
  return found.filter(Boolean);
};

/** 휴지통: 내 자료에서 버린 것과, 보드에서 내가 버렸거나 내가 관리하는 것. 보드 목록에 없는 보드는 내가 버린 것만. path는 있던 폴더까지의 길(그 폴더도 휴지통에 있으면 빈 배열). */
export const readTrash = async (ctx, query) => {
  const spaces = await spacesById(ctx, query);
  const all = [...spaces.values()];
  const unlisted = await boardsWithMyTrash(ctx, spaces);
  unlisted.forEach((space) => spaces.set(space.id, space));
  const whole = all.filter((space) => space.canManage);
  const mine = [...all.filter((space) => !space.canManage), ...unlisted].filter((space) => space.canWrite);
  const reach = [...whole.map(spaceQuery), ...mine.map((space) => ({ ...spaceQuery(space), trashedBy: ctx.user._id }))];
  if (!reach.length) return { items: [] };
  const rows = await DriveItem(ctx.academyId)
    .find({ $or: reach, live: false, trashedAt: { $ne: null }, purging: { $ne: true } })
    .sort({ trashedAt: -1, _id: 1 })
    .limit(TRASH_ROWS)
    .lean();
  const paths = await pathsOf(ctx.academyId, rows);
  return {
    items: rows.map((item) => {
      const space = spaces.get(idText(item.spaceId));
      const { restore, purge } = rightsOn(space, item, ctx.user);
      return { ...viewItem(item, space, ctx.user), spaceName: space.name, path: paths.get(idText(item)) ?? [], trashedAt: item.trashedAt, purgeAt: item.purgeAt, can: { change: false, restore, purge } };
    }),
  };
};
