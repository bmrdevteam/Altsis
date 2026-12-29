/** 그림 AI 설정 HTTP: 학원(자체 키)과 소유자(기본 키). 규칙은 services/aiImageSetting.js에 있다. */
import { logger } from "../log/logger.js";
import { PERMISSION_DENIED, __NOT_FOUND } from "../messages/index.js";
import { fail } from "../messages/sentences.js";
import { Academy } from "../models/index.js";
import { imageSettingView, planImageSetting } from "../services/aiImageSetting.js";
import { getPlatformSettings, savePlatformImageAi } from "../services/platformSettings.js";
import { canManageAcademy } from "../utils/academyScope.js";

const guarded = (run) => async (req, res) => {
  try {
    return await run(req, res);
  } catch (err) {
    logger.error(`ai image setting: ${err.message}`);
    return fail(res, 500, "serverError");
  }
};

const readAcademy = (academyId) => Academy.findOne({ academyId }, "aiProvider aiModel aiImageProvider +aiApiKey +aiImageApiKey").lean();

/** 학원을 읽어 run에 넘긴다. 남의 학원은 403, 없는 학원은 404. */
const withAcademy = (run) =>
  guarded(async (req, res) => {
    const { academyId } = req.params;
    if (!canManageAcademy(req.user, academyId)) return res.status(403).send({ message: PERMISSION_DENIED });
    const academy = await readAcademy(academyId);
    if (!academy) return res.status(404).send({ message: __NOT_FOUND("academy") });
    return run(req, res, academy);
  });

/** GET /academies/:academyId/ai/image — 자체 키 학원의 그림 AI */
export const getAcademyImageAi = withAcademy((req, res, academy) => res.status(200).send(imageSettingView(academy)));

/** PUT /academies/:academyId/ai/image { provider, apiKey? } */
export const updateAcademyImageAi = withAcademy(async (req, res, academy) => {
  const { academyId } = req.params;
  const plan = await planImageSetting(academy, req.body);
  if (plan.error) return res.status(400).send({ message: plan.error });
  await Academy.updateOne({ academyId }, { $set: plan.set, ...(plan.dropKey ? { $unset: { aiImageApiKey: 1 } } : {}) });
  return res.status(200).send(imageSettingView(await readAcademy(academyId)));
});

/** GET /platform/ai/image — 소유자 기본 그림 AI */
export const getPlatformImageAi = guarded(async (req, res) => res.status(200).send(imageSettingView(await getPlatformSettings())));

/** PUT /platform/ai/image { provider, apiKey? } */
export const updatePlatformImageAi = guarded(async (req, res) => {
  const plan = await planImageSetting(await getPlatformSettings(), req.body);
  if (plan.error) return res.status(400).send({ message: plan.error });
  return res.status(200).send(imageSettingView(await savePlatformImageAi(plan)));
});
