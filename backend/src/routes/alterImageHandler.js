/** Alter가 만든 그림의 내용을 준 사람에게만 보낸다. */
import { logger } from "../log/logger.js";
import { toPublicAlterError } from "../alter/core/errors.js";
import { readGeneratedImage } from "../services/alterImage.js";

/**
 * 본인이 만든 그림의 내용. 내려받기·슬라이드에 넣기·드라이브에 저장이 쓴다(파일 저장소는 주소가 달라 화면이 바로 읽지 못한다).
 * @route GET /ai/alter/image?key=
 */
export const getAlterImage = async (req, res) => {
  try {
    const image = await readGeneratedImage({ academyId: req.user.academyId, userId: String(req.user._id), key: req.query.key });
    if (!image) return res.status(404).send({ code: "NOT_FOUND", message: "그림을 찾을 수 없습니다." });
    res.set({ "Content-Type": image.mimeType, "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff" });
    return res.status(200).send(image.bytes);
  } catch (err) {
    if (err?.code === "NoSuchKey") return res.status(404).send({ code: "NOT_FOUND", message: "그림을 찾을 수 없습니다." });
    const { status, code, message } = toPublicAlterError(err);
    logger.error(`alter image read: ${err?.code || err?.message}`);
    return res.status(status).send({ code, message });
  }
};
