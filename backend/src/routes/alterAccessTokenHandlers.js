/**
 * 외부 AI 연결(MCP)용 개인 접근 토큰 HTTP. 업무 로직은 services/alterAccessTokens.js에 있다.
 */
import { toPublicAlterError } from "../alter/core/errors.js";
import { listMcpTools } from "../alter/mcp/server.js";
import { logger } from "../log/logger.js";
import { Academy } from "../models/index.js";
import {
  ACCESS_TOKEN_LIMITS,
  createAccessToken,
  listAccessTokens,
  revokeAccessToken,
} from "../services/alterAccessTokens.js";

const sendError = (res, err) => {
  const pub = toPublicAlterError(err);
  if (pub.status >= 500) logger.error(`alter access token: ${err?.message}`);
  return res.status(pub.status).send({ code: pub.code, message: pub.message });
};

/** @route GET /ai/alter/access-tokens */
export const list = async (req, res) => {
  try {
    const academy = await Academy.findOne({ academyId: req.user.academyId }).select("alterMcpEnabled").lean();
    const tokens = await listAccessTokens({ academyId: req.user.academyId, user: req.user });
    return res.status(200).send({
      tokens,
      mcpEnabled: academy?.alterMcpEnabled === true,
      limits: ACCESS_TOKEN_LIMITS,
      tools: listMcpTools().map((tool) => ({ name: tool.name, label: tool.title })),
    });
  } catch (err) {
    return sendError(res, err);
  }
};

/** @route POST /ai/alter/access-tokens  body: { season, name } — 원문 토큰은 이 응답에만 있다. */
export const create = async (req, res) => {
  try {
    const { token, item } = await createAccessToken({
      academyId: req.user.academyId,
      user: req.user,
      seasonId: req.body?.season,
      name: req.body?.name,
    });
    res.set("Cache-Control", "no-store");
    return res.status(201).send({ token, item });
  } catch (err) {
    return sendError(res, err);
  }
};

/** @route DELETE /ai/alter/access-tokens/:id */
export const remove = async (req, res) => {
  try {
    const item = await revokeAccessToken({ academyId: req.user.academyId, user: req.user, id: req.params.id });
    return res.status(200).send({ item });
  } catch (err) {
    return sendError(res, err);
  }
};
