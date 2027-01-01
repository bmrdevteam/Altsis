/** 받아쓴 글을 회의록으로 정리한다(services/voiceMinutes.js). 저장하지 않고 돌려준다. */
import { logger } from "../log/logger.js";
import { writeMinutes } from "../services/voiceMinutes.js";

/** @route POST /ai/voice-minutes { season, text } → { agenda, decisions, todos } */
export const makeVoiceMinutes = async (req, res) => {
  try {
    const minutes = await writeMinutes({ academyId: req.user.academyId, user: req.user, place: req.body?.season, text: req.body?.text });
    return res.status(200).send(minutes);
  } catch (err) {
    if (!err.status) logger.error(`voice minutes failed: ${err.message}`);
    return res.status(err.status || 500).send({ message: err.message, code: err.code });
  }
};
