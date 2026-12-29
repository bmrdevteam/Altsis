/**
 * 학원 소유자가 관리하는 외부 MCP 서버 HTTP. 업무 로직은 services/alterExternalMcp.js에 있다.
 * 경로는 /api/academies/:academyId/ai/mcp-servers, 소유자만(routes/academies.js).
 */
import { toPublicAlterError } from "../alter/core/errors.js";
import { logger } from "../log/logger.js";
import {
  EXTERNAL_MCP_LIMITS,
  addMcpServer,
  listMcpServers,
  removeMcpServer,
  syncMcpServer,
  updateMcpServer,
} from "../services/alterExternalMcp.js";
import { sentenceOf } from "../messages/sentences.js";

const sendError = (res, err) => {
  const pub = toPublicAlterError(err);
  if (pub.status >= 500) logger.error(`alter mcp server: ${err?.message} ${err?.detail || ""}`);
  return res.status(pub.status).send({ code: pub.code, message: pub.message, ...sentenceOf(err) });
};

/** @route GET /academies/:academyId/ai/mcp-servers */
export const list = async (req, res) => {
  try {
    const servers = await listMcpServers({ academyId: req.params.academyId });
    return res.status(200).send({ servers, limits: EXTERNAL_MCP_LIMITS });
  } catch (err) {
    return sendError(res, err);
  }
};

/** @route POST /academies/:academyId/ai/mcp-servers  body: { name, url, token? } */
export const create = async (req, res) => {
  try {
    const server = await addMcpServer({
      academyId: req.params.academyId,
      user: req.user,
      name: req.body?.name,
      url: req.body?.url,
      token: req.body?.token,
    });
    return res.status(201).send({ server });
  } catch (err) {
    return sendError(res, err);
  }
};

/** @route POST /academies/:academyId/ai/mcp-servers/:id/sync */
export const sync = async (req, res) => {
  try {
    const server = await syncMcpServer({ academyId: req.params.academyId, id: req.params.id });
    return res.status(200).send({ server });
  } catch (err) {
    return sendError(res, err);
  }
};

/** @route PUT /academies/:academyId/ai/mcp-servers/:id  body: { enabled?, allowedTools?, allowedFields?: { [tool]: string[] } } */
export const update = async (req, res) => {
  try {
    const server = await updateMcpServer({
      academyId: req.params.academyId,
      id: req.params.id,
      enabled: req.body?.enabled,
      allowedTools: req.body?.allowedTools,
      allowedFields: req.body?.allowedFields,
    });
    return res.status(200).send({ server });
  } catch (err) {
    return sendError(res, err);
  }
};

/** @route DELETE /academies/:academyId/ai/mcp-servers/:id */
export const remove = async (req, res) => {
  try {
    const result = await removeMcpServer({ academyId: req.params.academyId, id: req.params.id });
    return res.status(200).send(result);
  } catch (err) {
    return sendError(res, err);
  }
};
