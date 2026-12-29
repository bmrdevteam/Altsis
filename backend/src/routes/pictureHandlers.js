/** 그림 찾기 HTTP. 교사와 관리자만 쓴다. 찾기와 받기는 services/pictures/pixabay.js에 있다. */
import { logger } from "../log/logger.js";
import { sentence } from "../messages/sentences.js";
import { altLimitRoleOf } from "../services/aiUsageLimits.js";
import { loadPicture, picturesEnabled, searchPictures } from "../services/pictures/pixabay.js";

const KINDS = { PICTURES_OFF: "picturesOff", PICTURES_BUSY: "picturesBusy", PICTURE_NOT_FOUND: "pictureNotFound" };

const sendError = (res, err) => {
  if (!KINDS[err?.code]) logger.error(`pictures: ${err?.code || err?.message}`);
  return res.status(err?.status || 500).send(sentence(KINDS[err?.code] || "picturesUnavailable"));
};

const isStaff = async ({ user }) => (await altLimitRoleOf(user.academyId, user)) !== "student";

/** @route GET /ai/pictures?q=&orientation= — q가 없으면 쓸 수 있는지만 알린다. */
export const find = async (req, res) => {
  try {
    if (!picturesEnabled() || !(await isStaff(req))) return res.status(200).send({ enabled: false, pictures: [] });
    const pictures = await searchPictures(req.query.q, { orientation: String(req.query.orientation || "all") });
    return res.status(200).send({
      enabled: true,
      pictures: pictures.map(({ id, width, height, preview, page, user, tags }) => ({ id, width, height, preview, page, by: user, tags })),
    });
  } catch (err) {
    return sendError(res, err);
  }
};

/** @route GET /ai/pictures/:id — 그림 파일 */
export const load = async (req, res) => {
  try {
    if (!(await isStaff(req))) return res.status(403).send(sentence("picturesOff"));
    const { bytes, mime } = await loadPicture(req.params.id);
    res.set({ "Content-Type": mime, "Cache-Control": "private, max-age=86400", "X-Content-Type-Options": "nosniff" });
    return res.status(200).send(bytes);
  } catch (err) {
    return sendError(res, err);
  }
};
