/**
 * 홈페이지 글의 공유 링크 API. 규칙은 services/postPublicLink.js에 있다.
 */
import { sendFileBody } from "../_s3/sendFileBody.js";
import { logger } from "../log/logger.js";
import { bodyOf, fail } from "../messages/sentences.js";
import { sendSiteDoc } from "../_s3/sendSiteDoc.js";
import { changePostLink, closePostLink, openPostLink, readPostLink, resolveAddress, resolvePostLink } from "../services/postPublicLink.js";

const answer = (work) => async (req, res) => {
  try {
    const { view: link, error } = await work(req.user.academyId, req.params._id, req.user, req.body);
    if (error) return res.status(error.status).send(bodyOf(error));
    return res.status(200).send(link);
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

export const find = answer(readPostLink);
export const create = answer(openPostLink);
export const change = answer(changePostLink);
export const remove = answer(closePostLink);

/** 로그인 없이 여는 길 */
export const view = async (req, res) => {
  try {
    const { source, error } = await resolvePostLink(req.params.token);
    if (error) return res.status(error.status).send(bodyOf(error));
    return await sendFileBody(res, source.key);
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

/** 짧은 주소로 여는 길. 화면도 검색 로봇도 같은 문서를 받는다. */
export const viewAddress = async (req, res) => {
  try {
    const { source, searchable, error } = await resolveAddress(req.params.academyId, req.params.name);
    if (error) return res.status(error.status).send(bodyOf(error));
    return await sendSiteDoc(res, source.key, { searchable });
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};
