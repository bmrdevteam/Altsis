/**
 * ShareAPI namespace
 * @namespace APIs.ShareAPI
 * @description 보드 문서와 드라이브 파일의 외부 공유 링크. 규칙은 services/share/에 있다.
 */
import { sendFileBody } from "../_s3/sendFileBody.js";
import { logger } from "../log/logger.js";
import { fail } from "../messages/sentences.js";
import { isId } from "../services/drive/access.js";
import { ShareError } from "../services/share/errors.js";
import { closeShare, readShare, saveShare, sharedBodyKey, sharedFileUrl, viewShared } from "../services/share/links.js";

const refuse = (res, err) => {
  if (err instanceof ShareError) return fail(res, err.status, err.kind);
  logger.error(`share: ${err.message}`);
  return fail(res, 500, "serverError");
};

/** 링크를 다루는 길. body와 query에서 아는 칸만 읽는다. */
const manage = (work) => async (req, res) => {
  try {
    const { kind, id } = req.params;
    if (!isId(id)) return fail(res, 404, "shareNotFound");
    const { until, download } = req.body || {};
    const school = req.body?.school ?? req.query.school;
    const input = {
      ...(until === null || typeof until === "string" ? { until } : {}),
      ...(typeof download === "boolean" ? { download } : {}),
      ...(typeof school === "string" ? { school } : {}),
    };
    return res.status(200).send(await work({ academyId: req.user.academyId, user: req.user }, kind, id, input));
  } catch (err) {
    return refuse(res, err);
  }
};

/** @memberof APIs.ShareAPI
 * @function RShare API
 * @description 켜 둔 링크. 없으면 link가 null이다 */
export const find = manage(readShare);
/** @memberof APIs.ShareAPI
 * @function UShare API
 * @description 링크를 켜거나 기한·내려받기를 고친다
 * @param {string|null} [req.body.until] 열리는 마지막 날(YYYY-MM-DD). null이면 기한 없음
 * @param {boolean} [req.body.download]
 * @param {string} [req.body.school] 내 드라이브의 파일일 때 어느 학교의 것으로 보일지 */
export const save = manage(saveShare);
/** @memberof APIs.ShareAPI
 * @function DShare API
 * @description 링크를 끈다 */
export const remove = manage(closeShare);

/** 로그인 없이 여는 길 */
const open = (work) => async (req, res) => {
  try {
    return await work(req.params, res);
  } catch (err) {
    return refuse(res, err);
  }
};
export const view = open(async ({ academyId, secret }, res) => res.status(200).send(await viewShared(academyId, secret)));
export const body = open(async ({ academyId, secret }, res) => sendFileBody(res, await sharedBodyKey(academyId, secret)));
export const fileUrl = open(async ({ academyId, secret, index }, res) => res.status(200).send({ url: await sharedFileUrl(academyId, secret, index) }));
