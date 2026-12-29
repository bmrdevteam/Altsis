/**
 * 자료 폴더의 나무. 위아래는 parentId 하나로만 정한다. 길을 따로 저장하지 않으므로 옮기다 끊겨도 어긋나지 않는다.
 * 깊이 한도(DRIVE_LIMITS.depth)가 있어 위로 올라가는 조회는 많아야 그 수만큼이다.
 */
import { DriveItem } from "../../models/index.js";
import { DRIVE_LIMITS, DriveError } from "./limits.js";

const idText = (value) => String(value ?? "");

/**
 * 여러 항목의 위 폴더 길을 한꺼번에 찾는다.
 * @param {string} academyId
 * @param {Object[]} items parentId가 있는 항목
 * @returns {Promise<Map<string, { id: string, name: string }[]>>} 항목 id → 맨 위부터 바로 위 폴더까지. 위 폴더가 없거나 휴지통에 있는 항목은 들지 않는다
 */
export const pathsOf = async (academyId, items) => {
  const folders = new Map();
  let wanted = [...new Set(items.map((item) => idText(item.parentId)).filter(Boolean))];
  for (let level = 0; wanted.length && level <= DRIVE_LIMITS.depth; level += 1) {
    const found = await DriveItem(academyId)
      .find({ _id: { $in: wanted }, live: true, kind: "folder" })
      .select("name parentId")
      .lean();
    found.forEach((folder) => folders.set(idText(folder._id), folder));
    wanted = [...new Set(found.map((folder) => idText(folder.parentId)).filter((id) => id && !folders.has(id)))];
  }
  const paths = new Map();
  for (const item of items) {
    const path = [];
    let next = idText(item.parentId);
    while (next && folders.has(next) && path.length <= DRIVE_LIMITS.depth) {
      path.unshift({ id: next, name: folders.get(next).name });
      next = idText(folders.get(next).parentId);
    }
    if (!next) paths.set(idText(item._id), path);
  }
  return paths;
};

/** 항목 하나의 길. 위 폴더가 살아 있지 않으면 null. */
export const pathOf = async (academyId, item) => (await pathsOf(academyId, [item])).get(idText(item._id)) ?? null;

/**
 * 폴더 안에 든 살아 있는 것을 층마다 모은다(폴더 자신은 빼고).
 * @param {string} academyId
 * @param {Object} root
 * @param {{ max?: number }} [options] max를 넘으면 오류. 영구 삭제처럼 끝까지 가야 하는 일에는 주지 않는다
 * @returns {Promise<Object[][]>} 층마다의 항목. 비어 있으면 []
 */
export const levelsBelow = async (academyId, root, { max = Infinity } = {}) => {
  const levels = [];
  let parents = root.kind === "folder" ? [root._id] : [];
  let count = 0;
  while (parents.length) {
    const found = await DriveItem(academyId).find({ parentId: { $in: parents }, live: true }).lean();
    if (!found.length) break;
    count += found.length;
    if (count > max) throw new DriveError(409, "DRIVE_TOO_MANY");
    levels.push(found);
    parents = found.filter((item) => item.kind === "folder").map((item) => item._id);
  }
  return levels;
};

/**
 * 항목을 그 폴더 안에 넣어도 깊이 한도를 넘지 않는가. 넘은 것은 길을 찾지 못해 열리지 않는다.
 * @param {{ path: Object[] }} folder 넣을 폴더(access.js openFolder)
 * @param {Object} item
 * @param {Object[][]} levels levelsBelow(item)
 */
export const fitsDepth = (folder, item, levels) => {
  const folders = [[item], ...levels].filter((level) => level.some((row) => row.kind === "folder")).length;
  return folder.path.length + folders <= DRIVE_LIMITS.depth;
};
