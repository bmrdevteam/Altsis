/** 고급 모델 설정 HTTP: 학원(자체 키)과 소유자(기본 키). 규칙은 services/aiUpperSetting.js에 있다. */
import { logger } from "../log/logger.js";
import { FIELD_INVALID, PERMISSION_DENIED, __NOT_FOUND } from "../messages/index.js";
import { fail } from "../messages/sentences.js";
import { Academy } from "../models/index.js";
import { isUpperSelection, upperSettingView } from "../services/aiUpperSetting.js";
import { getPlatformSettings, savePlatformAi } from "../services/platformSettings.js";
import { canManageAcademy } from "../utils/academyScope.js";

const guarded = (run) => async (req, res) => {
  try {
    return await run(req, res);
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

/** 학원을 읽어 run에 넘긴다. 남의 학원은 403, 없는 학원은 404. */
const withAcademy = (run) =>
  guarded(async (req, res) => {
    const { academyId } = req.params;
    if (!canManageAcademy(req.user, academyId)) return res.status(403).send({ message: PERMISSION_DENIED });
    const academy = await Academy.findOne({ academyId });
    if (!academy) return res.status(404).send({ message: __NOT_FOUND("academy") });
    return run(req, res, academy);
  });

/** GET /academies/:academyId/ai/upper-model — 자체 키의 고급 모델 후보와 지금 값 */
export const getAcademyUpperModel = withAcademy((req, res, academy) => res.status(200).send(upperSettingView(academy)));

/** PUT /academies/:academyId/ai/upper-model { selected } */
export const updateAcademyUpperModel = withAcademy(async (req, res, academy) => {
  const { selected } = req.body;
  if (!isUpperSelection(academy, selected)) return res.status(400).send({ message: FIELD_INVALID("selected") });
  academy.aiUpperModel = selected;
  await academy.save();
  return res.status(200).send(upperSettingView(academy));
});

/** GET /platform/ai/upper-model — 소유자 기본 키의 고급 모델 후보와 지금 값 */
export const getPlatformUpperModel = guarded(async (req, res) => res.status(200).send(upperSettingView(await getPlatformSettings())));

/** PUT /platform/ai/upper-model { selected } */
export const updatePlatformUpperModel = guarded(async (req, res) => {
  const { selected } = req.body;
  if (!isUpperSelection(await getPlatformSettings(), selected)) return res.status(400).send({ message: FIELD_INVALID("selected") });
  return res.status(200).send(upperSettingView(await savePlatformAi({ upperModel: selected })));
});
