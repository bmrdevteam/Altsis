/** 목록의 작은 그림. 저장하거나 올릴 때 화면이 만들어 보낸다. 어느 버전의 것인지 함께 적어, 내용이 바뀌면 쓰지 않는다. */
import { DriveItem } from "../../models/index.js";
import { idText, isId, openFolder, openItem, openSpace } from "./access.js";
import { DRIVE_LIMITS, DriveError, denied, invalid } from "./limits.js";
import { spaceQuery } from "./place.js";

/** 보내 온 형식 이름을 믿지 않고 앞 글자로 정한다. */
const typeOf = (bytes) => {
  if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length > 12 && bytes.toString("latin1", 0, 4) === "RIFF" && bytes.toString("latin1", 8, 12) === "WEBP") return "image/webp";
  return null;
};

/** @param {{ size: number, body: Readable, version: string }} input */
export const saveThumb = async (ctx, id, { size, body, version }) => {
  const { item, rights } = await openItem(ctx, id);
  if (!rights.edit) throw denied();
  if (idText(item.versionId) !== version) throw new DriveError(409, "DRIVE_CHANGED");
  if (!size || size > DRIVE_LIMITS.thumbBytes) throw invalid("thumb");
  const chunks = [];
  for await (const chunk of body) chunks.push(chunk);
  const thumb = Buffer.concat(chunks);
  if (!typeOf(thumb)) throw invalid("thumb");
  await DriveItem(ctx.academyId).updateOne({ _id: item._id, versionId: item.versionId }, { $set: { thumb, thumbOf: item.versionId } });
};

/** 한 폴더 안의 작은 그림들. 하나씩 부르지 않게 모아 준다. */
export const readThumbs = async (ctx, { space: ref, parent, ids: list = "" }) => {
  const ids = list.split(",");
  if (ids.length > DRIVE_LIMITS.pageSize || !ids.every(isId)) throw invalid("ids");
  const space = await openSpace(ctx, ref);
  const folder = await openFolder(ctx, space, parent);
  const rows = await DriveItem(ctx.academyId)
    .find({ _id: { $in: ids }, ...spaceQuery(space), parentId: folder.id, live: true })
    .select("versionId thumbOf thumb")
    .lean();
  const shown = rows.filter((row) => row.thumb && idText(row.thumbOf) === idText(row.versionId));
  return {
    thumbs: Object.fromEntries(
      shown.map((row) => {
        const bytes = Buffer.from(row.thumb.buffer);
        return [idText(row), `data:${typeOf(bytes)};base64,${bytes.toString("base64")}`];
      })
    ),
  };
};
