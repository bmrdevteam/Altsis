/**
 * 사용자 정의 Alter 스킬 HTTP. 학교는 요청의 학기(season)로 정한다.
 * 업무 로직은 services/alterCustomSkills.js에 있다.
 */

import { toPublicAlterError } from "../alter/core/errors.js";
import { logger } from "../log/logger.js";
import {
  createCustomSkill,
  CUSTOM_SKILL_LIMITS,
  customSkillToolOptions,
  deleteCustomSkill,
  listCustomSkills,
  loadCustomSkillAccess,
  promoteCustomSkill,
  revertCustomSkill,
  updateCustomSkill,
} from "../services/alterCustomSkills.js";

const sendError = (res, err) => {
  const pub = toPublicAlterError(err);
  if (pub.status >= 500) logger.error(`alter custom skill: ${err?.message}`);
  return res.status(pub.status).send({ code: pub.code, message: pub.message });
};

const accessFor = (req) =>
  loadCustomSkillAccess({
    academyId: req.user.academyId,
    user: req.user,
    seasonId: req.query?.season || req.body?.season,
  });

/** @route GET /ai/alter/skills?season= */
export const list = async (req, res) => {
  try {
    const access = await accessFor(req);
    const skills = await listCustomSkills(req.user.academyId, access);
    return res.status(200).send({
      skills,
      tools: customSkillToolOptions(),
      limits: CUSTOM_SKILL_LIMITS,
      isStaff: access.isStaff,
    });
  } catch (err) {
    return sendError(res, err);
  }
};

/** @route POST /ai/alter/skills  body: { season, name, when, prompt, tools, visibility } */
export const create = async (req, res) => {
  try {
    const access = await accessFor(req);
    const skill = await createCustomSkill(req.user.academyId, access, req.body || {});
    return res.status(200).send({ skill });
  } catch (err) {
    return sendError(res, err);
  }
};

/** @route PUT /ai/alter/skills/:id  body: { season, name, when, prompt, tools } */
export const update = async (req, res) => {
  try {
    const access = await accessFor(req);
    const skill = await updateCustomSkill(req.user.academyId, access, req.params.id, req.body || {});
    return res.status(200).send({ skill });
  } catch (err) {
    return sendError(res, err);
  }
};

/** @route DELETE /ai/alter/skills/:id?season= */
export const remove = async (req, res) => {
  try {
    const access = await accessFor(req);
    await deleteCustomSkill(req.user.academyId, access, req.params.id);
    return res.status(200).send({});
  } catch (err) {
    return sendError(res, err);
  }
};

/** @route POST /ai/alter/skills/:id/promote  body: { season } */
export const promote = async (req, res) => {
  try {
    const access = await accessFor(req);
    const skill = await promoteCustomSkill(req.user.academyId, access, req.params.id);
    return res.status(200).send({ skill });
  } catch (err) {
    return sendError(res, err);
  }
};

/** @route POST /ai/alter/skills/:id/revert  body: { season, version } */
export const revert = async (req, res) => {
  try {
    const access = await accessFor(req);
    const skill = await revertCustomSkill(
      req.user.academyId,
      access,
      req.params.id,
      String(req.body?.version || "")
    );
    return res.status(200).send({ skill });
  } catch (err) {
    return sendError(res, err);
  }
};
