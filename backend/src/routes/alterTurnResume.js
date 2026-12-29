/**
 * POST /ai/alter 앞단: 본문에 resume({ cardId })가 있으면 남은 단계 하나를 맡고(#866 2차),
 * 서버가 만든 메시지로 바꿔 에이전트 턴으로 넘긴다. 화면이 함께 보낸 message·skill은 쓰지 않는다.
 */
import { toPublicAlterError } from "../alter/core/errors.js";
import { prepareResume, resumeCardId } from "../alter/skills/planResume.js";
import { SKILL_IDS } from "../services/aiSkills.js";
import { logger } from "../log/logger.js";

export const resumeTurn = async (req, res, next) => {
  try {
    const cardId = resumeCardId(req.body);
    if (!cardId) return next();
    const resume = await prepareResume({
      academyId: req.user.academyId,
      userId: req.user._id,
      cardId,
      seasonId: req.body?.season,
      conversationId: req.body?.conversationId,
    });
    req.body = { ...req.body, message: resume.message, skill: SKILL_IDS.AGENT, autoDetectSkill: false, customSkillId: undefined };
    req._alterResume = resume;
    return next();
  } catch (err) {
    const pub = toPublicAlterError(err);
    if (pub.status >= 500) logger.error(`alter resume: ${err?.message}`);
    return res.status(pub.status).send({ code: pub.code, message: pub.message });
  }
};
