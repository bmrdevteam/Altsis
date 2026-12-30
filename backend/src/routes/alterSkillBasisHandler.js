/**
 * 설정 카드의 「바탕」에 보일 자료: 이 보드와 수업에 실제로 있는 것만, 수와 함께(services/skillBasis.js).
 * @route GET /ai/alter/skill-basis?season=&skill=&board=&syllabus=
 */
import { logger } from "../log/logger.js";
import { toPublicAlterError } from "../alter/core/errors.js";
import { entryOf } from "../services/aiEntry.js";
import { assertSeasonAiAccess, resolveSkillId } from "../services/aiSkills.js";
import { listSkillBasis } from "../services/skillBasis.js";

const idOf = (value) => (typeof value === "string" ? value : "");

export const getSkillBasis = async (req, res) => {
  try {
    const { academyId } = req.user;
    const skill = resolveSkillId(idOf(req.query.skill));
    const { academy, season, school } = await assertSeasonAiAccess(academyId, req.user, req.query.season, { ...entryOf({ skill }), allowStudent: false });
    const basis = await listSkillBasis({
      skill, academyId, academy, user: req.user, season, school,
      boardId: idOf(req.query.board), syllabusId: idOf(req.query.syllabus),
    });
    return res.status(200).send({ basis });
  } catch (err) {
    const { status, code, message } = toPublicAlterError(err);
    logger.error(err?.message || message);
    return res.status(status).send({ code, message });
  }
};
