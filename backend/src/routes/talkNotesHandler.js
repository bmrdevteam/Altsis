/** 받아쓴 글을 대화 정리로 만든다(services/talkNotes.js). 저장하지 않고 돌려준다. */
import { logger } from "../log/logger.js";
import { writeNotes } from "../services/talkNotes.js";

/** @route POST /ai/talk-notes { season, text } → { talked, decisions, todos } */
export const makeTalkNotes = async (req, res) => {
  try {
    const notes = await writeNotes({ academyId: req.user.academyId, user: req.user, place: req.body?.season, text: req.body?.text });
    return res.status(200).send(notes);
  } catch (err) {
    if (!err.status) logger.error(`talk notes failed: ${err.message}`);
    return res.status(err.status || 500).send({ message: err.message, code: err.code });
  }
};
