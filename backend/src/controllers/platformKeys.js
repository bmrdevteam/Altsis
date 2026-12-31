/** 소유자 「키 관리」 HTTP. 하는 일은 services/serviceKeys에 있다. */
import { logger } from "../log/logger.js";
import { fail } from "../messages/sentences.js";
import { checkAllServices } from "../services/serviceKeys/check.js";
import { changeServiceKeyDay, changeServiceKeys, listServiceKeys, ServiceKeyError } from "../services/serviceKeys/index.js";

const answer = (work) => async (req, res) => {
  try {
    return res.status(200).send(await work(req));
  } catch (err) {
    if (err instanceof ServiceKeyError) return res.status(err.status).send({ message: err.code });
    logger.error(`service keys: ${err.message}`);
    return fail(res, 500, "serverError");
  }
};

/**
 * @memberof APIs.PlatformAPI
 * @function RPlatformKeys API
 * @route GET /platform/keys — 저장했는지와 바꿀 날. 비밀 값은 보내지 않는다
 * @auth owner
 */
export const find = answer(() => listServiceKeys());

/**
 * @memberof APIs.PlatformAPI
 * @function CPlatformKeysCheck API
 * @route POST /platform/keys/check — 서비스마다 지금 들어가지는지
 * @auth owner
 */
export const check = answer(async () => ({ states: await checkAllServices() }));

/**
 * @memberof APIs.PlatformAPI
 * @function UPlatformKeys API
 * @route PUT /platform/keys/:service { secret: { 이름: 새 값 } } — 그 회사가 거절하면 저장하지 않는다(KEY_REFUSED).
 * 요청 기록은 secret이라는 칸을 통째로 가린다(utils/sanitizeLogBody.js). 칸 이름을 바꾸면 키가 로그에 남는다
 * @auth owner
 */
export const change = answer(async (req) => {
  const state = await changeServiceKeys(req.params.service, req.body.secret);
  return { ...(await listServiceKeys()), state };
});

/**
 * @memberof APIs.PlatformAPI
 * @function UPlatformKeyDay API
 * @route PUT /platform/keys/:service/date { changeOn: "YYYY-MM-DD" | null }
 * @auth owner
 */
export const changeDay = answer(async (req) => {
  await changeServiceKeyDay(req.params.service, req.body.changeOn ?? null);
  return listServiceKeys();
});
