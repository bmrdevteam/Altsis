/**
 * 폴더 안에 이름을 놓는 일. 같은 폴더의 같은 이름은 DB의 유일 색인이 막으므로, 먼저 묻고 쓰지 않고 쓰고 나서 부딪힌 것을 푼다.
 */
import { DriveItem } from "../../models/index.js";
import { DriveError } from "./limits.js";
import { freeName, nameKeyOf } from "./names.js";

const DUPLICATE_KEY = 11000;
/** 이름을 고른 사이 다른 사람이 같은 이름을 쓴 경우만 다시 한다. */
const MAX_TRIES = 8;

export const spaceQuery = (space) => ({ spaceType: space.type, spaceId: space.id });

/** 그 폴더에 있는 이름(nameKey). names를 주면 그 가운데 있는 것만. */
export const namesIn = async (academyId, space, parentId, names) => {
  const rows = await DriveItem(academyId)
    .find({ ...spaceQuery(space), parentId, live: true, ...(names ? { nameKey: { $in: names.map(nameKeyOf) } } : {}) })
    .select("nameKey")
    .lean();
  return new Set(rows.map((row) => row.nameKey));
};

/**
 * 이름을 정해 쓴다.
 * @param {{ academyId: string, space: Object, parentId: unknown, name: string, isFolder: boolean, keepBoth?: boolean }} target
 *   keepBoth면 이름이 겹칠 때 「(2)」를 붙이고, 아니면 409.
 * @param {(name: { name: string, nameKey: string }) => Promise<Object|null>} write 그 이름으로 만들거나 고친다
 */
export const placeNamed = async ({ academyId, space, parentId, name, isFolder, keepBoth = false }, write) => {
  let next = name;
  for (let tries = 0; tries < MAX_TRIES; tries += 1) {
    try {
      return await write({ name: next, nameKey: nameKeyOf(next) });
    } catch (err) {
      if (err?.code !== DUPLICATE_KEY || !err.keyPattern?.nameKey) throw err;
      if (!keepBoth) throw new DriveError(409, "DRIVE_NAME_TAKEN");
      next = freeName(name, await namesIn(academyId, space, parentId), isFolder);
    }
  }
  throw new DriveError(409, "DRIVE_NAME_TAKEN");
};
