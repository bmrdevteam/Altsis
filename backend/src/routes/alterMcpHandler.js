/**
 * POST /api/ai/mcp — 외부 AI 클라이언트(MCP Streamable HTTP, JSON 응답만).
 *
 * 인증은 Authorization: Bearer — 개인 접근 토큰이나 OAuth 접근 토큰(altsis_oat_…). 세션 쿠키는 보지 않는다(교차 사이트 요청 방지).
 * 토큰이 없거나 틀리면 401에 OAuth 보호 자원 메타데이터 주소를 붙인다(앱이 로그인을 시작할 수 있게).
 * 요청마다 토큰 주인에게 채팅과 같은 학기·학교·역할 검사와 학원 MCP 스위치를 다시 본다.
 * 브라우저에서 온 요청(Origin 머리글)은 Altsis 화면 주소일 때만 받는다.
 */
import { logger } from "../log/logger.js";
import { toPublicAlterError } from "../alter/core/errors.js";
import { handleMcpMessage, mcpTools } from "../alter/mcp/server.js";
import { isSchoolManager } from "../utils/schoolManager.js";
import { resolveMcpAccess } from "../alter/policy/access.js";
import { actorFromAlterCtx } from "../alter/policy/skillGate.js";
import { authenticateAccessToken } from "../services/alterAccessTokens.js";
import { OAUTH_PREFIX, bearerChallenge, publicBase } from "../services/alterOAuthCore.js";
import { authenticateOAuthAccess } from "../services/alterOAuthGrants.js";
import { recordAlterAudit } from "../services/alterAudit.js";
import { Registration } from "../models/index.js";
import { appendAlterTurn } from "../services/alterConversations.js";
import { proposesOverMcp } from "../alter/tools/mcpExposure.js";
import { isInboxTool } from "../alter/mcp/inboxTools.js";
import { buildMcpInbox } from "./alterMcpInbox.js";

const WINDOW_MS = 60 * 1000;
export const MCP_REQUESTS_PER_MINUTE = 60;
/** 인증 전, 접속 주소마다 1분에 받는 요청 수(여러 사람이 한 주소를 쓸 수 있어 넉넉히). */
export const MCP_IP_REQUESTS_PER_MINUTE = 300;
const hits = new Map();

/** 키마다 1분에 limit번(기본: 토큰마다 60번). 프로세스 메모리라 여러 서버면 서버마다 센다. */
export const takeMcpSlot = (key, now = Date.now(), limit = MCP_REQUESTS_PER_MINUTE) => {
  const row = hits.get(key);
  if (!row || now - row.start >= WINDOW_MS) {
    hits.set(key, { start: now, count: 1 });
    if (hits.size > 5000) {
      for (const [k, v] of hits) if (now - v.start >= WINDOW_MS) hits.delete(k);
    }
    return true;
  }
  row.count += 1;
  return row.count <= limit;
};
export const resetMcpSlots = () => hits.clear();

const bearer = (req) => {
  const header = String(req.headers?.authorization || "");
  return header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
};

const originAllowed = (req) => {
  const origin = req.headers?.origin;
  if (!origin) return true;
  const allowed = String(process.env.URL || "").trim().replace(/\/$/, "");
  return Boolean(allowed) && origin === allowed;
};

const tooMany = (res, id) =>
  res.status(429).set("Retry-After", "60").send({
    jsonrpc: "2.0",
    id,
    error: { code: -32002, message: "요청이 너무 많습니다. 잠시 후 다시 시도해 주세요." },
  });

/** 접근 거절·한도는 그 HTTP 상태로, 내부 오류는 500, 나머지는 200 본문의 JSON-RPC 오류로. */
const httpStatusFor = (status) => {
  if ([401, 403, 429].includes(status)) return status;
  return status >= 500 ? 500 : 200;
};

const unauthorized = (res, sent) =>
  res
    .status(401)
    .set("WWW-Authenticate", bearerChallenge({ invalid: sent }))
    .send({ jsonrpc: "2.0", id: null, error: { code: -32001, message: "토큰이 없거나 만료되었습니다." } });

/** 앞머리로 OAuth 접근 토큰과 개인 접근 토큰을 나눈다. 둘 다 { academyId, user, seasonId, tokenId }. */
export const authenticateBearer = (raw) =>
  String(raw || "").startsWith(OAUTH_PREFIX.access) ? authenticateOAuthAccess(raw) : authenticateAccessToken(raw);

/**
 * 결과에서 가릴 이 학교 학생 이름(지금 학기 등록). 학생 정보는 MCP로 내보내지 않기로 했는데, 개인 일정 메모처럼
 * 자유롭게 적는 칸에 이름이 들어 나갔다(2026-12-19 커넥터 실측). 칸이 아니라 이름으로 막는다(mcp/output.js).
 */
export const loadSeasonStudentNames = async (ctx) => {
  const season = ctx?.season?._id || ctx?.seasonId;
  if (!ctx?.academyId || !season) return [];
  const rows = await Registration(ctx.academyId).find({ season, role: "student" }).select("userName").lean();
  return rows.map((row) => row?.userName).filter(Boolean);
};

/**
 * 밖의 AI 앱이 만든 확인 카드를 토큰 주인의 새 Alter 대화에 놓는다. 사용자는 돌려준 주소로 그 대화를 열어
 * 채팅과 같은 카드에서 확인을 눌러야 저장된다. 지금 연 대화는 바꾸지 않는다(activate false).
 */
export const saveMcpDraft = async (ctx, tool, result, append = appendAlterTurn) => {
  const saved = await append({
    academyId: ctx.academyId,
    userId: ctx.user._id,
    seasonId: ctx.seasonId,
    userMessage: `AI 앱이 만든 ${tool.label || tool.name} 초안`,
    assistantMessage: String(result.confirmation?.summary || result.summary || ""), // 카드 요약(고르는 칸 안내 포함)
    confirmation: result.confirmation,
    activate: false,
  });
  const id = String(saved?.conversation?._id || "");
  if (!id) throw new Error("확인 카드를 대화에 두지 못했습니다.");
  return { path: `/alter/open/${encodeURIComponent(id)}` };
};

export const createMcpHandler = (deps = {}) => {
  const authenticate = deps.authenticate || authenticateBearer;
  const studentNames = deps.loadStudentNames || loadSeasonStudentNames;
  const resolveAccess = deps.resolveAccess || resolveMcpAccess;
  const audit = deps.audit || recordAlterAudit;
  const saveDraft = deps.saveDraft || saveMcpDraft;
  const buildInbox = deps.buildInbox || buildMcpInbox;
  return async (req, res) => {
    if (!originAllowed(req)) {
      return res.status(403).json({ jsonrpc: "2.0", id: req.body?.id ?? null, error: { code: -32003, message: "허용되지 않은 출처입니다." } });
    }
    const message = req.body;
    try {
      if (!takeMcpSlot(`ip:${req.ip || ""}`, Date.now(), MCP_IP_REQUESTS_PER_MINUTE)) {
        return tooMany(res, message?.id ?? null);
      }
      const raw = bearer(req);
      const auth = raw ? await authenticate(raw) : null;
      if (!auth) return unauthorized(res, Boolean(raw));
      if (!takeMcpSlot(`token:${auth.tokenId}`)) return tooMany(res, message?.id ?? null);
      const access = await resolveAccess(auth.academyId, auth.user, auth.seasonId);
      const loadContext = async () => {
        // AI 키는 도구 맥락에 넣지 않는다.
        const academy = typeof access.academy?.toObject === "function" ? access.academy.toObject() : { ...access.academy };
        delete academy.aiApiKey;
        return {
          academyId: auth.academyId,
          user: auth.user,
          academy,
          school: access.school,
          season: access.season,
          seasonId: String(access.season?._id || auth.seasonId),
          registration: access.registration,
          isSchoolManager: isSchoolManager(auth.user, access.school?._id),
          message: "",
          screen: {},
          pageContext: {},
        };
      };
      const reply = await handleMcpMessage(message, {
        loadContext,
        loadStudentNames: studentNames,
        saveDraft,
        inbox: buildInbox({ auth, access, loadContext }),
        siteUrl: publicBase(),
        // 도구 이름과 오류 종류만 남긴다(저장소가 공개라 Actions·로그에 학교 자료를 싣지 않는다).
        onToolError: (tool, err) => logger.error(`mcp tool ${tool.name}: ${err?.code || err?.name || "error"} ${String(err?.message || "").slice(0, 120)}`),
      });
      // 알림(id 없음)으로 온 호출은 실행하지 않으므로 감사에도 남기지 않는다.
      if (reply && message?.method === "tools/call") {
        const called = String(message?.params?.name || "");
        // 요청함에 결과를 돌려주는 것도 카드만 만든다(저장은 선생님이 누를 때).
        const proposes = isInboxTool(called) ? called === "submit_result" : proposesOverMcp(mcpTools().find((tool) => tool.name === called));
        await audit({
          academyId: auth.academyId,
          userId: String(auth.user._id),
          // 채팅 기록과 같은 역할 이름(teacher 등)으로 남긴다. 계정 종류(member)로는 구분되지 않는다.
          role: actorFromAlterCtx({
            user: auth.user,
            registration: access.registration,
            isSchoolManager: isSchoolManager(auth.user, access.school?._id),
          }).role,
          skillId: `mcp:${String(message?.params?.name || "").slice(0, 60)}`,
          // 제안 도구는 카드만 만든다(저장은 사용자가 화면에서 누를 때 채팅과 같은 감사가 남는다).
          kind: proposes ? "write" : "read",
          decision: reply?.error || reply?.result?.isError ? "deny" : proposes ? "propose" : "execute",
          reasonCode: "MCP",
          // 무엇을 물었는지(민감 정보는 감사 기록 쪽에서 가린다), 어느 토큰으로, 어느 망에서.
          query: JSON.stringify(message?.params?.arguments ?? {}).slice(0, 300),
          tokenId: String(auth.tokenId || ""),
          clientIp: req.ip || "",
        }).catch((err) => logger.warn(`mcp audit: ${err?.message || err}`));
      }
      if (!reply) return res.status(202).end();
      return res.status(200).json(reply);
    } catch (err) {
      const pub = toPublicAlterError(err);
      if (pub.status >= 500) logger.error(`mcp: ${err?.message || err}`);
      return res.status(httpStatusFor(pub.status)).json({
        jsonrpc: "2.0",
        id: message?.id ?? null,
        error: { code: pub.status === 403 ? -32003 : -32000, message: pub.message },
      });
    }
  };
};

export const runMcp = createMcpHandler();

export const mcpMethodNotAllowed = (req, res) => res.status(405).set("Allow", "POST").end();

/**
 * 본문이 JSON이 아니면 JSON-RPC 의 파싱 오류(-32700)로 답한다.
 * 본문은 앱 전체의 파서가 먼저 읽으므로, 앱에 오류 처리기로 건다. 다른 오류는 그대로 넘긴다.
 */
export const mcpParseError = (err, req, res, next) => {
  if (err?.type !== "entity.parse.failed") return next(err);
  return res.status(400).json({
    jsonrpc: "2.0",
    id: null,
    error: { code: -32700, message: "요청 본문이 올바른 JSON이 아닙니다." },
  });
};
