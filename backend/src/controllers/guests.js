/**
 * GuestAPI namespace
 * @namespace APIs.GuestAPI
 * @description 활동을 계정 없이 내는 링크와 접수증. 규칙은 services/guest/에 있다.
 */
import { logger } from "../log/logger.js";
import { fail } from "../messages/sentences.js";
import { isId } from "../services/drive/access.js";
import { closeGuestLink, readGuestLink, saveGuestLink } from "../services/guest/links.js";
import { cancelReceipt, editReceipt, submitAsGuest, viewGuestForm, viewReceipt } from "../services/guest/submit.js";
import { ShareError } from "../services/share/errors.js";

const answer = (work) => async (req, res) => {
  try {
    return res.status(200).send((await work(req)) ?? {});
  } catch (err) {
    if (err instanceof ShareError) return err.body ? res.status(err.status).send(err.body) : fail(res, err.status, err.kind, err.params);
    logger.error(`guest: ${err.message}`);
    return fail(res, 500, "serverError");
  }
};

/** 링크를 다루는 길(로그인). body에서 아는 칸만 읽는다. */
const manage = (work) =>
  answer((req) => {
    if (!isId(req.params.form)) throw new ShareError(404, "guestNotFound");
    const { until, purpose, keepMonths } = req.body || {};
    const input = {
      ...(typeof until === "string" ? { until } : {}),
      ...(typeof purpose === "string" ? { purpose } : {}),
      ...(keepMonths !== undefined ? { keepMonths } : {}),
    };
    return work({ academyId: req.user.academyId, user: req.user }, req.params.form, input);
  });

/** @memberof APIs.GuestAPI
 * @function RGuestLink API
 * @description 켜 둔 링크(없으면 link가 null)와, 밖에는 보이지 않는 칸의 이름 */
export const findLink = manage(readGuestLink);
/** @memberof APIs.GuestAPI
 * @function UGuestLink API
 * @description 링크를 켜거나 고친다
 * @param {string} [req.body.until] 받는 마지막 날(YYYY-MM-DD)
 * @param {string} [req.body.purpose] 개인정보를 모으는 까닭
 * @param {number} [req.body.keepMonths] 마감 뒤 지울 때까지의 달 수(1~36) */
export const saveLink = manage(saveGuestLink);
/** @memberof APIs.GuestAPI
 * @function DGuestLink API
 * @description 링크를 끈다. 낸 사람의 접수증은 그대로 열린다 */
export const removeLink = manage(closeGuestLink);

/** 아래는 로그인 없이 연다 */
export const view = answer(({ params }) => viewGuestForm(params.academyId, params.secret));
export const submit = answer(({ params, body }) => submitAsGuest(params.academyId, params.secret, body || {}));
export const receipt = answer(({ params }) => viewReceipt(params.academyId, params.key));
export const edit = answer(({ params, body }) => editReceipt(params.academyId, params.key, body || {}));
export const cancel = answer(({ params }) => cancelReceipt(params.academyId, params.key));
