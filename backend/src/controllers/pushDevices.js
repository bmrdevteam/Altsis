/** 잠금화면 알림을 받는 기기: 등록, 이 기기가 받는 중인지, 해제. (APIs.NotificationAPI) */
import { logger } from "../log/logger.js";
import { FIELD_REQUIRED } from "../messages/index.js";
import { fail } from "../messages/sentences.js";
import { isPushDeviceOn, removePushSubscription, upsertPushSubscription } from "../services/pushDevices.js";

/**
 * @memberof APIs.NotificationAPI
 * @function CPushSubscription API
 * @description Web Push 구독 등록
 */
export const subscribePush = async (req, res) => {
  try {
    if (!req.body?.endpoint || !req.body?.keys) {
      return res.status(400).send({ message: FIELD_REQUIRED("subscription") });
    }
    if (
      typeof req.body.endpoint !== "string" ||
      typeof req.body.keys?.p256dh !== "string" ||
      typeof req.body.keys?.auth !== "string"
    ) {
      return res.status(400).send({ message: "INVALID_SUBSCRIPTION" });
    }

    await upsertPushSubscription(
      req.user.academyId,
      req.user,
      {
        endpoint: req.body.endpoint,
        keys: req.body.keys,
        expirationTime: req.body.expirationTime ?? null,
      },
      typeof req.headers["user-agent"] === "string"
        ? req.headers["user-agent"].slice(0, 512)
        : ""
    );

    return res.status(200).send({ success: true });
  } catch (err) {
    if (err.message === "INVALID_SUBSCRIPTION") {
      return res.status(400).send({ message: "INVALID_SUBSCRIPTION" });
    }
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

/**
 * @memberof APIs.NotificationAPI
 * @function RPushDevice API
 * @description 이 기기가 내 잠금화면 알림을 받는 중인지 (스위치는 기기마다 따로다)
 */
export const findPushDevice = async (req, res) => {
  try {
    const { endpoint } = req.query;
    if (typeof endpoint !== "string" || !endpoint) {
      return res.status(400).send({ message: FIELD_REQUIRED("endpoint") });
    }
    return res.status(200).send({ on: await isPushDeviceOn(req.user.academyId, req.user, endpoint) });
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

/**
 * @memberof APIs.NotificationAPI
 * @function DPushSubscription API
 * @description 한 기기의 Web Push 구독 해제. 어느 기기인지(endpoint) 없으면 거절한다.
 */
export const unsubscribePush = async (req, res) => {
  try {
    const endpoint = req.query?.endpoint || req.body?.endpoint;
    if (typeof endpoint !== "string" || !endpoint) {
      return res.status(400).send({ message: FIELD_REQUIRED("endpoint") });
    }
    await removePushSubscription(req.user.academyId, req.user, endpoint);
    return res.status(200).send({ success: true });
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};
