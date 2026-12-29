/** 잠금화면 알림을 받는 기기의 등록·확인·해제. 보내는 일은 webPush.js가 한다. */
import { NotificationSetting, PushSubscription } from "../models/index.js";

/**
 * 구독 저장 (endpoint upsert)
 */
export const upsertPushSubscription = async (
  academyId,
  user,
  subscription,
  userAgent = ""
) => {
  if (!subscription?.endpoint || !subscription?.keys?.p256dh || !subscription?.keys?.auth) {
    throw new Error("INVALID_SUBSCRIPTION");
  }

  return PushSubscription(academyId).findOneAndUpdate(
    { endpoint: subscription.endpoint },
    {
      user: user._id,
      userId: user.userId,
      endpoint: subscription.endpoint,
      keys: {
        p256dh: subscription.keys.p256dh,
        auth: subscription.keys.auth,
      },
      expirationTime: subscription.expirationTime ?? null,
      userAgent: userAgent || "",
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
};

/** 이 기기(endpoint)가 이 사용자의 잠금화면 알림을 받는 중인지. 계정의 스위치도 함께 본다. */
export const isPushDeviceOn = async (academyId, user, endpoint) => {
  const setting = await NotificationSetting(academyId).findOne({ user: user._id }).select("settings.webPushEnabled").lean();
  return (
    setting?.settings?.webPushEnabled === true &&
    Boolean(await PushSubscription(academyId).exists({ user: user._id, endpoint }))
  );
};

/**
 * 한 기기의 구독만 지운다. 다른 기기의 등록은 건드리지 않는다.
 * 남은 기기가 없으면 계정의 잠금화면 알림도 끈다.
 */
export const removePushSubscription = async (academyId, user, endpoint) => {
  await PushSubscription(academyId).deleteOne({ user: user._id, endpoint });
  if (await PushSubscription(academyId).exists({ user: user._id })) return;
  await NotificationSetting(academyId).updateOne({ user: user._id }, { $set: { "settings.webPushEnabled": false } });
};
