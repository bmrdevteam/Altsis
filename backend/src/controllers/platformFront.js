/**
 * Altsis 첫 페이지와 도입 API. 고르기는 소유자만, 보기는 누구나. 규칙은 services/platformFront.js에 있다.
 */
import { sendSiteDoc } from "../_s3/sendSiteDoc.js";
import { logger } from "../log/logger.js";
import { bodyOf, fail } from "../messages/sentences.js";
import { chooseFrontSite, frontView, resolveFrontSite } from "../services/platformFront.js";

const answer = (work) => async (req, res) => {
  try {
    return await work(req, res);
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

/** GET /platform/front — 자리마다 고른 홈페이지 */
export const find = answer(async (req, res) => res.status(200).send(await frontView()));

/** PUT /platform/front/:slot — { address } 홈페이지 고르기. 비우면 처음 것으로 */
export const change = answer(async (req, res) => {
  const { view, error } = await chooseFrontSite(req.params.slot, req.body.address);
  return error ? res.status(error.status).send(bodyOf(error)) : res.status(200).send(view);
});

/** GET /platform/front/:slot — 로그인 없이 보는 문서. 고른 것이 없으면 204(앱에 든 것을 보인다) */
export const view = answer(async (req, res) => {
  const source = await resolveFrontSite(req.params.slot);
  if (!source) return res.status(204).end();
  return sendSiteDoc(res, source.key, { searchable: true });
});
