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
import { readFolder, readItem, readSpace, readSpaces, readTrash, searchItems, viewItem } from "../services/drive/read.js";
import { readHtml, readText } from "../services/drive/text.js";
import { readThumbs, saveThumb } from "../services/drive/thumbs.js";
import { copyItem, importReceived, moveItem, openReceivedContent } from "../services/drive/transfer.js";
import { purgeTrashed, restoreItem, trashItem } from "../services/drive/trash.js";
import { listVersions, openContent, restoreVersion, saveContent, signItem, uploadVersion } from "../services/drive/versions.js";
import { createFolder, findSameNames, renameItem, setCoEdit, uploadFile } from "../services/drive/write.js";
import { isPlanError } from "../services/entitlement.js";

const contextOf = (req) => ({ academyId: req.user.academyId, user: req.user, features: req.driveFeatures });

/** 문자열 값만 남긴다(배열·객체로 온 값은 버린다). */
const texts = (source) => Object.fromEntries(Object.entries(source || {}).filter(([, value]) => typeof value === "string"));

const isKnown = (err) => err instanceof DriveError || isPlanError(err);

/** 아는 오류는 그 상태와 코드로, 나머지는 500으로 답한다. */
const refuse = (req, res, err) => {
  if (isKnown(err)) return res.status(err.status).send({ message: err.code });
  logger.error(`drive ${req.method} ${req.path}: ${err.message}`);
  return fail(res, 500, "serverError");
};

/** 처리기 하나: 결과를 200으로 답한다. */
const answer = (work) => async (req, res) => {
  try {
    return res.status(200).send((await work(contextOf(req), req)) ?? {});
  } catch (err) {
    return refuse(req, res, err);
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

/** 본문이 곧 파일인 요청. */
const bodyOf = (req) => {
  if (!/^\d+$/.test(req.headers["content-length"] || "")) throw invalid("size");
  return { size: Number(req.headers["content-length"]), body: req };
};
/** 위와 같고, 이름은 쿼리로 받는다. */
const fileOf = (req) => {
  const { name } = texts(req.query);
  if (!name) throw invalid("name");
  return { name, ...bodyOf(req) };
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
 * @description 잠깐 쓰는 다운로드 주소. view=true면 브라우저에서 여는 주소. version을 주면 그 버전 */
export const signFile = answer((ctx, req) => signItem(ctx, req.params.id, { view: req.query.view === "true", version: texts(req.query).version }));

/**
 * 파일 내용을 그대로 흘려보내는 처리기. 이 주소를 브라우저로 열어도 문서로 열리지 않게 답한다
 * (올린 HTML이 이 서버의 이름으로 돌면 읽는 사람의 권한을 쓸 수 있다).
 */
const sendContent = (open) => async (req, res) => {
  try {
    const { size, stream } = await open(contextOf(req), req);
    // 첫 조각이 오기 전에 실패하면(파일이 없다) 오류로 답할 수 있다. 보내는 도중이면 끊는 수밖에 없다.
    stream.on("error", (err) => (res.headersSent ? res.destroy(err) : refuse(req, res, err)));
    res.on("close", () => stream.destroy());
    stream.once("readable", () => {
      if (res.headersSent || res.destroyed) return;
      res.status(200).set({
        "Content-Type": "application/octet-stream",
        "Content-Length": String(size),
        "Content-Disposition": "attachment",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      });
      stream.pipe(res);
    });
  } catch (err) {
    refuse(req, res, err);
  }
};

/**
 * @memberof APIs.DriveAPI
 * @function RDriveContent API
 * @description 파일 내용 그대로. 화면의 편집기와 읽는 칸, 글·채팅·양식에 붙이는 창이 받는다
 * @param {string} [req.query.version] 없으면 지금 버전
 */
export const findContent = sendContent((ctx, req) => openContent(ctx, req.params.id, texts(req.query).version));

/** @memberof APIs.DriveAPI
 * @function RDriveReceivedContent API
 * @description 받은 파일(글 첨부·채팅 파일)의 내용. query: { id: 받은 파일 목록의 id } */
export const findReceivedContent = sendContent((ctx, req) => openReceivedContent(ctx, texts(req.query).id));

/**
 * @memberof APIs.DriveAPI
 * @function UDriveContent API
 * @description 편집기에서 저장. 본문이 곧 파일이다
 * @param {string} req.query.base 연 버전(item.version). 그사이 바뀌었으면 409 DRIVE_CHANGED
 * @param {string} [req.query.lost] 편집기가 저장하지 못해 빠진 것. 「종류:개수」를 쉼표로
 * @param {string} [req.query.over] 있으면 먼저 저장된 것을 덮는 저장. 그 버전을 기록에 남긴다
 */
export const updateContent = answer(async (ctx, req) => {
  const { base, lost, over } = texts(req.query);
  return shown(ctx, await saveContent(ctx, req.params.id, { ...bodyOf(req), base, lost, over: Boolean(over) }));
});

/** @memberof APIs.DriveAPI
 * @function RDriveText API
 * @description 파일에서 뽑은 글(편집기가 열지 못하는 hwp·docx 등) */
export const findText = answer((ctx, req) => readText(ctx, req.params.id));

/** @memberof APIs.DriveAPI
 * @function RDriveHtml API
 * @description 워드 파일(docx)을 HTML로. 화면이 문서(마크다운)로 옮긴다 */
export const findHtml = answer((ctx, req) => readHtml(ctx, req.params.id));

/** @memberof APIs.DriveAPI
 * @function RDriveVersions API
 * @description 버전 기록. 고칠 수 있는 사람만 */
export const findVersions = answer((ctx, req) => listVersions(ctx, req.params.id));

/** @memberof APIs.DriveAPI
 * @function CDriveRestoreVersion API
 * @description 옛 버전으로 복원. 옛 내용으로 새 버전을 만든다 */
export const restoreOld = answer(async (ctx, req) => shown(ctx, await restoreVersion(ctx, req.params.id, req.params.version)));

/** @memberof APIs.DriveAPI
 * @function RDriveThumbs API
 * @description 한 폴더의 작은 그림들. query: { space, parent, ids: 쉼표로 이은 id } */
export const findThumbs = answer((ctx, req) => readThumbs(ctx, texts(req.query)));

/** @memberof APIs.DriveAPI
 * @function UDriveThumb API
 * @description 화면이 만든 작은 그림(JPEG·WebP). query: { version } */
export const updateThumb = answer((ctx, req) => saveThumb(ctx, req.params.id, { ...bodyOf(req), version: texts(req.query).version }));

/** @memberof APIs.DriveAPI
 * @function RDriveSearch API
 * @description 이름과 내용으로 찾기. space를 주면 그 자리만 */
export const search = answer((ctx, req) => searchItems(ctx, texts(req.query)));

/** @memberof APIs.DriveAPI
 * @function RDriveTrash API
 * @description 휴지통 */
export const findTrash = answer((ctx, req) => readTrash(ctx, texts(req.query)));

/** @memberof APIs.DriveAPI
 * @function CDriveFolder API
 * @description 폴더 만들기. body: { space, parent, name, reuse }. reuse가 true면 같은 이름의 폴더가 있을 때 그것을 준다 */
export const addFolder = answer(async (ctx, req) => shown(ctx, await createFolder(ctx, { ...texts(req.body), reuse: req.body?.reuse === true })));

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
 * @description 이름 바꾸기 { name, keepBoth?: boolean }(겹치면 「(2)」를 붙인다. 없으면 409), 또는 「함께 편집」 켜고 끄기 { coEdit: boolean } */
export const update = answer(async (ctx, req) => {
  const { id } = req.params;
  const coEdit = req.body?.coEdit;
  if (typeof coEdit === "boolean") return shown(ctx, await setCoEdit(ctx, id, coEdit));
  return shown(ctx, await renameItem(ctx, id, texts(req.body).name, { keepBoth: req.body?.keepBoth === true }));
});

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
