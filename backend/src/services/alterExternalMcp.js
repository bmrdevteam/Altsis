/**
 * 학원 소유자가 허용한 외부 MCP 서버(Streamable HTTP)를 Alter가 부른다.
 * - 서버 등록·도구 목록 받기·허용 도구 고르기·지우기는 소유자만(routes/academies.js).
 * - Alter는 허용한 서버의 허용한 도구만 부른다. 결과는 외부 글이라 untrusted로 다룬다.
 * - 연결은 utils/safeHttp.js(https, 공개 주소만, 리다이렉트 없음, 크기·시간 제한)로 한다.
 * - 토큰은 ENCKEY_S로 감싸 저장하고 응답에 넣지 않는다. 키가 없으면 토큰 있는 서버는 저장하지 않는다.
 * - 학원 스위치(alterExternalMcpEnabled, 기본 꺼짐)가 꺼져 있으면 부르지 않는다.
 */
import { AlterError } from "../alter/core/errors.js";
import { maskSensitiveText } from "../alter/core/safety.js";
import { conn } from "../_database/mongodb/index.js";
import { Academy, AlterMcpServer } from "../models/index.js";
import { checkPublicHttpsUrl, safeHttpsPost } from "../utils/safeHttp.js";
import { openSecret, sealSecret, secretKey } from "../utils/secretBox.js";

export const MCP_PROTOCOL_VERSION = "2025-06-18";
export const EXTERNAL_MCP_LIMITS = Object.freeze({
  servers: 5,
  toolsPerServer: 50,
  catalog: 20,
  argsChars: 2000,
  resultChars: 4000,
});

const NAME_RE = /^[a-z][a-z0-9-]{1,29}$/;
const ACADEMY_RE = /^[a-zA-Z0-9]{2,20}$/;
const TOOL_NAME_RE = /^[a-zA-Z0-9_.\-/]{1,64}$/;

const fail = (code, status, message) => new AlterError(code, status, message);

const oneLine = (value, max) =>
  String(value || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);

const knownAcademy = (academyId) =>
  ACADEMY_RE.test(String(academyId || "")) && academyId !== "root" && Boolean(conn[academyId]);

const requireAcademy = (academyId) => {
  if (!knownAcademy(academyId)) throw fail("NOT_FOUND", 404, "학원을 찾을 수 없습니다.");
};

// ── MCP 요청 ──────────────────────────────────────────

/** SSE 응답에서 id가 맞는 JSON-RPC 메시지를 찾는다. */
const fromSse = (text, id) => {
  for (const block of String(text || "").split(/\r?\n\r?\n/)) {
    const data = block
      .split(/\r?\n/)
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trimStart())
      .join("\n");
    if (!data) continue;
    try {
      const msg = JSON.parse(data);
      if (msg && msg.id === id) return msg;
    } catch {
      // 다른 이벤트
    }
  }
  return null;
};

const parseRpc = (res, id) => {
  const type = String(res.headers?.["content-type"] || "");
  if (type.includes("text/event-stream")) return fromSse(res.body, id);
  try {
    const msg = JSON.parse(res.body || "null");
    if (Array.isArray(msg)) return msg.find((row) => row?.id === id) || null;
    return msg;
  } catch {
    return null;
  }
};

const unavailable = (detail) => {
  const err = fail("MCP_UNAVAILABLE", 502, "외부 MCP 서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.");
  err.detail = detail;
  return err;
};

/**
 * 한 번의 세션: initialize → initialized → 요청. 서버마다 세션을 따로 두지 않는다.
 * @param {{ url: string, token?: string }} target
 */
export const mcpCall = async (target, method, params, deps = {}) => {
  const post = deps.post || safeHttpsPost;
  const base = {
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
    "MCP-Protocol-Version": MCP_PROTOCOL_VERSION,
    ...(target.token ? { Authorization: `Bearer ${target.token}` } : {}),
  };
  const send = async (message, sessionId) => {
    try {
      return await post(target.url, {
        headers: { ...base, ...(sessionId ? { "Mcp-Session-Id": sessionId } : {}) },
        body: JSON.stringify(message),
      });
    } catch (err) {
      if (err?.code === "BLOCKED_ADDRESS") {
        throw fail("MCP_BLOCKED", 400, "내부망 주소나 https가 아닌 주소에는 연결할 수 없습니다.");
      }
      throw unavailable(err?.code || "request");
    }
  };
  const init = await send({
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: {
      protocolVersion: MCP_PROTOCOL_VERSION,
      capabilities: {},
      clientInfo: { name: "altsis-alter", version: "1.0.0" },
    },
  });
  if (init.status === 401 || init.status === 403) {
    throw fail("MCP_UNAUTHORIZED", 400, "외부 MCP 서버가 인증을 거절했습니다. 토큰을 확인해 주세요.");
  }
  const hello = parseRpc(init, 1);
  if (init.status >= 400 || !hello?.result) throw unavailable(`initialize ${init.status}`);
  const sessionId = String(init.headers?.["mcp-session-id"] || "").slice(0, 200) || undefined;
  await send({ jsonrpc: "2.0", method: "notifications/initialized" }, sessionId);
  const res = await send({ jsonrpc: "2.0", id: 2, method, params }, sessionId);
  const msg = parseRpc(res, 2);
  if (res.status >= 400 || !msg) throw unavailable(`${method} ${res.status}`);
  if (msg.error) {
    const err = fail("MCP_ERROR", 502, "외부 MCP 서버가 오류를 돌려주었습니다.");
    err.detail = oneLine(msg.error?.message, 200);
    throw err;
  }
  return { result: msg.result || {}, serverName: oneLine(hello.result?.serverInfo?.name, 80) };
};

// ── 소유자 관리 ──────────────────────────────────────────

const publicServer = (doc) => ({
  _id: String(doc._id),
  name: doc.name,
  url: doc.url,
  hasToken: Boolean(doc.authToken),
  enabled: doc.enabled !== false,
  serverName: doc.serverName || "",
  lastSyncedAt: doc.lastSyncedAt || null,
  lastError: doc.lastError || "",
  tools: (doc.tools || []).map((tool) => ({
    name: tool.name,
    title: tool.title || "",
    description: tool.description || "",
    readOnlyHint: tool.readOnlyHint === true,
    allowed: tool.allowed === true,
  })),
});

const toolsFromList = (result, previous = []) => {
  const allowedBefore = new Set(previous.filter((tool) => tool.allowed).map((tool) => tool.name));
  const list = Array.isArray(result?.tools) ? result.tools : [];
  return list
    .filter((tool) => TOOL_NAME_RE.test(String(tool?.name || "")))
    .slice(0, EXTERNAL_MCP_LIMITS.toolsPerServer)
    .map((tool) => ({
      name: String(tool.name),
      title: oneLine(tool.title || tool.annotations?.title, 80),
      description: oneLine(tool.description, 300),
      readOnlyHint: tool.annotations?.readOnlyHint === true,
      // 다시 받아도 같은 이름의 도구는 허용을 유지한다(새 도구는 꺼진 채로 온다).
      allowed: allowedBefore.has(String(tool.name)),
      inputSchema: tool.inputSchema && typeof tool.inputSchema === "object" ? tool.inputSchema : {},
    }));
};

export const listMcpServers = async ({ academyId }) => {
  requireAcademy(academyId);
  const docs = await AlterMcpServer(academyId).find({}).select("+authToken").sort({ createdAt: 1 }).lean();
  return docs.map(publicServer);
};

const syncTools = async (academyId, doc, deps) => {
  const token = openSecret(doc.authToken || "");
  try {
    const { result, serverName } = await mcpCall({ url: doc.url, token }, "tools/list", {}, deps);
    await AlterMcpServer(academyId).updateOne(
      { _id: doc._id },
      { $set: { tools: toolsFromList(result, doc.tools), serverName, lastSyncedAt: new Date(), lastError: "" } }
    );
  } catch (err) {
    await AlterMcpServer(academyId).updateOne({ _id: doc._id }, { $set: { lastError: oneLine(err?.message, 200) } });
    throw err;
  }
};

const loadServer = async (academyId, id) => {
  if (!/^[a-f0-9]{24}$/.test(String(id || ""))) throw fail("NOT_FOUND", 404, "서버를 찾을 수 없습니다.");
  const doc = await AlterMcpServer(academyId).findById(id).select("+authToken").lean();
  if (!doc) throw fail("NOT_FOUND", 404, "서버를 찾을 수 없습니다.");
  return doc;
};

/** 서버 추가. 주소를 확인하고 도구 목록을 받아 온다(도구는 모두 꺼진 채로). */
export const addMcpServer = async ({ academyId, user, name, url, token }, deps = {}) => {
  requireAcademy(academyId);
  const cleanName = String(name || "").trim().toLowerCase();
  if (!NAME_RE.test(cleanName)) {
    throw fail("INVALID_INPUT", 400, "이름은 영문 소문자로 시작하는 2~30자(영문 소문자·숫자·-)로 적어 주세요.");
  }
  const checked = checkPublicHttpsUrl(url);
  if (checked.error) throw fail("INVALID_INPUT", 400, checked.error);
  const rawToken = String(token || "").trim();
  if (rawToken.length > 2000) throw fail("INVALID_INPUT", 400, "토큰이 너무 깁니다.");
  if (rawToken && !(deps.key === undefined ? secretKey() : deps.key)) {
    throw fail("MCP_NOT_CONFIGURED", 503, "이 서버에는 토큰을 암호화할 키가 없어 토큰이 필요한 서버를 등록할 수 없습니다.");
  }
  const count = await AlterMcpServer(academyId).countDocuments({});
  if (count >= EXTERNAL_MCP_LIMITS.servers) {
    throw fail("LIMIT_REACHED", 400, `외부 MCP 서버는 ${EXTERNAL_MCP_LIMITS.servers}개까지 등록할 수 있습니다.`);
  }
  if (await AlterMcpServer(academyId).exists({ name: cleanName })) {
    throw fail("INVALID_INPUT", 400, "같은 이름의 서버가 있습니다.");
  }
  // 저장 전에 한 번 연결해 본다. 안 되면 저장하지 않는다.
  const { result, serverName } = await mcpCall({ url: checked.url.toString(), token: rawToken }, "tools/list", {}, deps);
  const doc = await AlterMcpServer(academyId).create({
    name: cleanName,
    url: checked.url.toString(),
    authToken: rawToken ? sealSecret(rawToken) : "",
    tools: toolsFromList(result),
    serverName,
    lastSyncedAt: new Date(),
    createdBy: user?._id || null,
  });
  return publicServer(await AlterMcpServer(academyId).findById(doc._id).select("+authToken").lean());
};

/** 도구 목록을 다시 받는다. */
export const syncMcpServer = async ({ academyId, id }, deps = {}) => {
  requireAcademy(academyId);
  const doc = await loadServer(academyId, id);
  await syncTools(academyId, doc, deps);
  return publicServer(await loadServer(academyId, id));
};

/** 켜고 끄기, 허용 도구 고르기. */
export const updateMcpServer = async ({ academyId, id, enabled, allowedTools }) => {
  requireAcademy(academyId);
  const doc = await loadServer(academyId, id);
  const set = {};
  if (typeof enabled === "boolean") set.enabled = enabled;
  if (Array.isArray(allowedTools)) {
    const allow = new Set(allowedTools.map(String));
    set.tools = (doc.tools || []).map((tool) => ({ ...tool, allowed: allow.has(tool.name) }));
  }
  if (Object.keys(set).length) await AlterMcpServer(academyId).updateOne({ _id: doc._id }, { $set: set });
  return publicServer(await loadServer(academyId, id));
};

export const removeMcpServer = async ({ academyId, id }) => {
  requireAcademy(academyId);
  const doc = await loadServer(academyId, id);
  await AlterMcpServer(academyId).deleteOne({ _id: doc._id });
  return { removed: true };
};

// ── Alter가 쓰는 쪽 ──────────────────────────────────────────

const flagOn = async (academyId, deps) => {
  const academy = deps.findAcademy
    ? await deps.findAcademy(academyId)
    : await Academy.findOne({ academyId }).select("alterExternalMcpEnabled isActivated").lean();
  return academy?.alterExternalMcpEnabled === true && academy?.isActivated !== false;
};

/** 프롬프트에 넣을 허용 도구 목록. 켜진 서버의 허용 도구만, 최대 catalog개. */
export const externalToolCatalog = async ({ academyId }) => {
  if (!knownAcademy(academyId)) return [];
  const docs = await AlterMcpServer(academyId).find({ enabled: true }).sort({ createdAt: 1 }).lean();
  const rows = [];
  for (const doc of docs) {
    for (const tool of doc.tools || []) {
      if (tool.allowed !== true) continue;
      rows.push({
        server: doc.name,
        tool: tool.name,
        title: tool.title || "",
        description: oneLine(tool.description, 120),
        // 인자 이름만 알려 준다(스키마 전체는 넣지 않는다).
        params: Object.keys(tool.inputSchema?.properties || {}).slice(0, 8),
      });
    }
  }
  return rows.slice(0, EXTERNAL_MCP_LIMITS.catalog);
};

/** 인자 속 글의 연락처·주민번호 같은 값을 가린다. */
export const maskArguments = (value, depth = 0) => {
  if (depth > 6) return null;
  if (typeof value === "string") return maskSensitiveText(value).text;
  if (Array.isArray(value)) return value.slice(0, 50).map((row) => maskArguments(row, depth + 1));
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .slice(0, 30)
        .map(([key, row]) => [String(key).slice(0, 64), maskArguments(row, depth + 1)])
    );
  }
  return typeof value === "number" || typeof value === "boolean" || value === null ? value : null;
};

/** MCP 결과의 글만 모은다. 그림·파일은 이름만 알린다. */
const resultText = (result) => {
  const parts = [];
  for (const item of Array.isArray(result?.content) ? result.content : []) {
    if (item?.type === "text") parts.push(String(item.text || ""));
    else if (item?.type === "resource" && typeof item.resource?.text === "string") parts.push(item.resource.text);
    else if (item?.type) parts.push(`[${item.type}]`);
  }
  if (!parts.length && result?.structuredContent) parts.push(JSON.stringify(result.structuredContent));
  return parts.join("\n").trim();
};

/**
 * 허용한 외부 도구 하나를 부른다.
 * @returns {Promise<{ text: string, truncated: boolean, isError: boolean }>}
 */
export const callExternalTool = async ({ academyId, server, tool, args }, deps = {}) => {
  if (!knownAcademy(academyId)) throw fail("NOT_FOUND", 404, "학원을 찾을 수 없습니다.");
  if (!(await flagOn(academyId, deps))) {
    throw fail("MCP_DISABLED", 403, "이 학원은 외부 MCP 서버 연결이 꺼져 있습니다.");
  }
  const doc = await AlterMcpServer(academyId)
    .findOne({ name: String(server || "").toLowerCase(), enabled: true })
    .select("+authToken")
    .lean();
  const entry = (doc?.tools || []).find((row) => row.name === tool && row.allowed === true);
  if (!doc || !entry) {
    throw fail("MCP_NOT_ALLOWED", 403, "학원 소유자가 허용하지 않은 외부 도구입니다. 허용된 목록에서 골라 주세요.");
  }
  const masked = maskArguments(args && typeof args === "object" && !Array.isArray(args) ? args : {});
  if (JSON.stringify(masked).length > EXTERNAL_MCP_LIMITS.argsChars) {
    throw fail("INVALID_INPUT", 400, `외부 도구 인자는 ${EXTERNAL_MCP_LIMITS.argsChars}자까지입니다.`);
  }
  const { result } = await mcpCall(
    { url: doc.url, token: openSecret(doc.authToken || "") },
    "tools/call",
    { name: entry.name, arguments: masked },
    deps
  );
  const text = resultText(result);
  return {
    text: text.slice(0, EXTERNAL_MCP_LIMITS.resultChars),
    truncated: text.length > EXTERNAL_MCP_LIMITS.resultChars,
    isError: result?.isError === true,
  };
};
