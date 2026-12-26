/**
 * DriveAPI namespace
 * @namespace APIs.DriveAPI
 * @description 자료 드라이브(내 자료·보드 자료). 업무 로직과 권한은 services/drive/에 있고, 여기서는 요청을 값으로 읽어 넘긴다.
 * 오류는 모두 `{ message: 코드 }`이고 화면이 사전(common:err.<코드>)에서 글을 찾는다.
 */
import { logger } from "../log/logger.js";
import { fail } from "../messages/sentences.js";
import { isId } from "../services/drive/access.js";
import { DRIVE_LIMITS, DriveError, invalid } from "../services/drive/limits.js";
import { schoolUsage, setSchoolLimits } from "../services/drive/quota.js";
import { readFolder, readItem, readSpace, readSpaces, readTrash, searchItems, signItem, viewItem } from "../services/drive/read.js";
import { copyItem, importReceived, moveItem } from "../services/drive/transfer.js";
import { purgeTrashed, restoreItem, trashItem } from "../services/drive/trash.js";
import { createFolder, findSameNames, renameItem, uploadFile, uploadVersion } from "../services/drive/write.js";
import { isPlanError } from "../services/entitlement.js";

const contextOf = (req) => ({ academyId: req.user.academyId, user: req.user, features: req.driveFeatures });

/** 문자열 값만 남긴다(배열·객체로 온 값은 버린다). */
const texts = (source) => Object.fromEntries(Object.entries(source || {}).filter(([, value]) => typeof value === "string"));

const isKnown = (err) => err instanceof DriveError || isPlanError(err);

/** 처리기 하나: 결과를 200으로, 아는 오류는 그 상태와 코드로 답한다. */
const answer = (work) => async (req, res) => {
  try {
    return res.status(200).send((await work(contextOf(req), req)) ?? {});
  } catch (err) {
    if (isKnown(err)) return res.status(err.status).send({ message: err.code });
    logger.error(`drive ${req.method} ${req.path}: ${err.message}`);
    return fail(res, 500, "serverError");
  }
};

/** 만들거나 바꾼 항목 하나를 화면의 모양으로. */
const shown = (ctx, { item, space }) => ({ item: viewItem(item, space, ctx.user) });

/** 여러 개를 차례로. 하나가 막혀도 나머지는 하고, 하나마다의 결과를 준다. */
const each = (work) =>
  answer(async (ctx, { body }) => {
    const ids = body?.ids;
    if (!Array.isArray(ids) || !ids.length || ids.length > DRIVE_LIMITS.batch || !ids.every(isId)) throw invalid("ids");
    const input = texts(body);
    const results = [];
    for (const id of new Set(ids)) {
      try {
        results.push({ id, ok: true, ...(await work(ctx, id, input)) });
      } catch (err) {
        if (!isKnown(err)) logger.error(`drive item ${id}: ${err.message}`);
        results.push({ id, ok: false, message: isKnown(err) ? err.code : "UNKNOWN" });
      }
    }
    return { results };
  });

/** 본문이 파일인 요청의 크기. 이름은 쿼리로 받는다. */
const fileOf = (req) => {
  const { name } = texts(req.query);
  if (!name) throw invalid("name");
  if (!/^\d+$/.test(req.headers["content-length"] || "")) throw invalid("size");
  return { name, size: Number(req.headers["content-length"]), body: req };
};

/**
 * @memberof APIs.DriveAPI
 * @function RDriveSpaces API
 * @description 내 자료와 이 학교에서 읽을 수 있는 보드. 학부모 전용 계정이면 me가 null이다.
 * @param {string} req.query.school
 * @param {string} [req.query.season]
 */
export const findSpaces = answer((ctx, req) => readSpaces(ctx, texts(req.query)));

/**
 * @memberof APIs.DriveAPI
 * @function RDriveSpace API
 * @description 자리 하나(`me` 또는 보드 id)의 사용량·한도와 보는 사람 수
 */
export const findSpace = answer((ctx, req) => {
  const { season } = texts(req.query);
  return readSpace(ctx, req.params.space, { season: isId(season) ? season : undefined });
});

/**
 * @memberof APIs.DriveAPI
 * @function RDriveItems API
 * @description 폴더 안 한 쪽
 * @param {string} req.query.space
 * @param {string} [req.query.parent] 없으면 맨 위
 * @param {"modified"|"name"|"size"} [req.query.sort="modified"]
 * @param {"asc"|"desc"} [req.query.order]
 * @param {string} [req.query.cursor] 앞 쪽의 nextCursor
 */
export const findItems = answer((ctx, req) => readFolder(ctx, texts(req.query)));

/** @memberof APIs.DriveAPI
 * @function RDriveItem API
 * @description 항목 하나와 맨 위부터의 길 */
export const findItem = answer((ctx, req) => readItem(ctx, req.params.id));

/** @memberof APIs.DriveAPI
 * @function RDriveSignedUrl API
 * @description 잠깐 쓰는 다운로드 주소. view=true면 브라우저에서 여는 주소 */
export const signFile = answer((ctx, req) => signItem(ctx, req.params.id, { view: req.query.view === "true" }));

/** @memberof APIs.DriveAPI
 * @function RDriveSearch API
 * @description 이름으로 찾기. space를 주면 그 자리만 */
export const search = answer((ctx, req) => searchItems(ctx, texts(req.query)));

/** @memberof APIs.DriveAPI
 * @function RDriveTrash API
 * @description 휴지통 */
export const findTrash = answer((ctx, req) => readTrash(ctx, texts(req.query)));

/** @memberof APIs.DriveAPI
 * @function CDriveFolder API
 * @description 폴더 만들기. body: { space, parent, name } */
export const addFolder = answer(async (ctx, req) => shown(ctx, await createFolder(ctx, texts(req.body))));

/** @memberof APIs.DriveAPI
 * @function CDriveSameNames API
 * @description 올리기 전에 같은 이름이 있는지. body: { space, parent, names: string[] } */
export const checkNames = answer(async (ctx, req) => ({
  same: await findSameNames(ctx, { ...texts(req.body), names: req.body?.names }),
}));

/**
 * @memberof APIs.DriveAPI
 * @function CDriveFile API
 * @description 파일 하나 업로드. 본문이 곧 파일이다(application/octet-stream). 여러 조각(multipart)으로 싸지 않으므로
 * 크기를 받기 전에 알고, 서버 메모리에 모으지 않고 S3로 흘려보낸다.
 * @param {string} req.query.space
 * @param {string} [req.query.parent]
 * @param {string} req.query.name
 * @param {"true"} [req.query.keepBoth] 이름이 겹치면 「(2)」를 붙인다. 없으면 409
 */
export const addFile = answer(async (ctx, req) => {
  const { space, parent, keepBoth } = texts(req.query);
  return shown(ctx, await uploadFile(ctx, { space, parent, keepBoth: keepBoth === "true", ...fileOf(req) }));
});

/** @memberof APIs.DriveAPI
 * @function CDriveVersion API
 * @description 이미 있는 파일의 새 버전 업로드. 본문과 name은 CDriveFile과 같다 */
export const addVersion = answer(async (ctx, req) => shown(ctx, await uploadVersion(ctx, req.params.id, fileOf(req))));

/** @memberof APIs.DriveAPI
 * @function UDriveItem API
 * @description 이름 바꾸기. body: { name } */
export const rename = answer(async (ctx, req) => shown(ctx, await renameItem(ctx, req.params.id, texts(req.body).name)));

/** @memberof APIs.DriveAPI
 * @function UDriveMove API
 * @description 이동. body: { ids, space, parent }. 다른 자리로 옮기면 사본을 만들고 원본을 휴지통에 넣는다 */
export const move = each(async (ctx, id, to) => shown(ctx, await moveItem(ctx, id, to)));

/** @memberof APIs.DriveAPI
 * @function CDriveCopy API
 * @description 사본 만들기. body: { ids, space, parent } */
export const copy = each(async (ctx, id, to) => shown(ctx, await copyItem(ctx, id, to)));

/** @memberof APIs.DriveAPI
 * @function UDriveTrash API
 * @description 휴지통에 넣기. body: { ids } */
export const trash = each(async (ctx, id) => {
  await trashItem(ctx, id);
});

/** @memberof APIs.DriveAPI
 * @function UDriveRestore API
 * @description 휴지통에서 복원. body: { ids }. 있던 폴더가 없으면 맨 위로 가고 toTop이 true다 */
export const restore = each(async (ctx, id) => {
  const done = await restoreItem(ctx, id);
  return { ...shown(ctx, done), toTop: done.toTop };
});

/** @memberof APIs.DriveAPI
 * @function DDriveItem API
 * @description 휴지통에 있는 것을 영구 삭제 */
export const purge = answer((ctx, req) => purgeTrashed(ctx, req.params.id));

/** @memberof APIs.DriveAPI
 * @function CDriveImport API
 * @description 받은 파일의 사본을 내 자료에 둔다. body: { id: 받은 파일 목록의 id, parent } */
export const importFile = answer(async (ctx, req) => shown(ctx, await importReceived(ctx, texts(req.body))));

/** @memberof APIs.DriveAPI
 * @function RDriveUsage API
 * @description 학교 관리자: 한도와 사람마다의 사용량(숫자만) */
export const findUsage = answer((ctx, req) => schoolUsage(ctx, texts(req.query).school));

/** @memberof APIs.DriveAPI
 * @function UDriveLimits API
 * @description 학교 관리자: 한 사람이 쓸 수 있는 크기. body: { school, teacher, student } (바이트) */
export const updateLimits = answer((ctx, req) => setSchoolLimits(ctx, texts(req.body).school, { teacher: req.body?.teacher, student: req.body?.student }));
