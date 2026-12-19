/**
 * 요청함으로 돌아온 결과를 검사하고 원래 Alter 대화에 카드로 놓는다(#2179 후속).
 *
 * 결과 모양은 따로 두지 않는다. 요청 종류의 Alter 도구(alter/inbox/contract.js INBOX_KINDS) 입력이 곧 결과 모양이고,
 * 같은 도구를 같은 레지스트리·게이트(runTool)로 돌려 Alter가 쓸 때와 같은 검사를 받는다.
 * - 문서: 도구가 만든 문서 카드(draft)를 놓는다. 저장하지 않는 카드다.
 * - 활동: 도구가 만든 확인 카드를 놓는다. 공개 범위는 교사가 카드에서 고르고(기본 비공개), 확인을 눌러야 저장된다.
 * 저장 위치(보드)와 고정 입력은 요청이 정한 값으로 덮어쓴다. 에이전트가 보낸 같은 칸은 버린다.
 * 돌아온 글은 학교 밖 AI가 쓴 글이다. 문서 카드에 source "inbox"를 달아, 다음 턴이 그 글을 읽으면 바깥 글로 다룬다.
 */
import { mcpCardChoice } from "../alter/core/cardChoice.js";
import { INBOX_KINDS } from "../alter/inbox/contract.js";
import { buildSkillGate } from "../alter/policy/skillGate.js";
import { listTools, runTool } from "../alter/tools/registry.js";
import { appendAlterTurnOrStartNew } from "./alterConversations.js";
import { particle } from "../alter/core/particle.js";

const asObject = (value) => (value && typeof value === "object" && !Array.isArray(value) ? value : {});

/** 도구에 넘길 입력: 에이전트 결과에서 요청이 정한 칸을 지우고 요청 값을 넣는다. */
export const inboxToolArgs = (request, payload) => {
  const spec = INBOX_KINDS[request.kind];
  const given = { ...asObject(payload) };
  for (const key of ["board", "publish", "next_steps", ...Object.keys(spec?.fixed || {})]) delete given[key];
  return { ...given, ...asObject(request.target), ...(spec?.fixed || {}) };
};

const who = (name) => String(name || "").trim() || "내 AI";

/** 돌려받은 결과를 알리는 대화 글. */
export const returnedMessage = (request, clientName, kindHasCard) => {
  const name = who(clientName);
  const title = request.title ? `「${request.title}」 ` : "";
  const tail = kindHasCard
    ? "아직 저장하지 않았어요. 카드에서 공개 범위를 고르고 확인을 눌러야 저장돼요."
    : "미리보기로 확인하고, 필요하면 받기나 옮기기를 눌러 주세요.";
  return `${name}${particle(name, "이/가")} 요청함에서 ${title}초안을 써서 돌려줬어요. ${tail}`;
};

/**
 * @param {object} p
 * @param {object} p.request 요청 문서(lean)
 * @param {object} p.payload 에이전트가 보낸 result
 * @param {object} p.ctx 토큰 주인의 도구 맥락(MCP loadContext)
 * @param {string} p.clientName
 * @param {{ append?: Function, tools?: () => object[] }} [deps]
 * @returns {Promise<{ summary: string, path: string, cardId?: string } | { error: string }>}
 */
export const placeInboxResult = async ({ request, payload, ctx, clientName }, deps = {}) => {
  const spec = INBOX_KINDS[request.kind];
  const tool = (deps.tools || listTools)().find((item) => item.name === spec?.tool);
  if (!spec || !tool) return { error: "이 요청 종류는 결과를 받을 수 없습니다." };
  const args = inboxToolArgs(request, payload);
  const parsed = tool.input.safeParse(args);
  if (!parsed.success) {
    const issue = parsed.error.issues?.[0];
    return { error: `결과 모양이 맞지 않습니다: ${issue ? `${issue.path?.join(".") || "result"} ${issue.message}` : "형식 오류"}` };
  }
  const cardChoice = tool.needsConfirm ? mcpCardChoice({ mcpFixed: spec.fixed }) : null;
  const runCtx = {
    ...ctx,
    userMessage: request.brief,
    taskRequest: request.brief,
    turnFacts: { inboxResult: true },
    ...(cardChoice ? { cardChoice } : {}),
    conversationId: request.conversationId || "",
    skillGate: buildSkillGate(ctx, null),
    deps: { ...(ctx.deps || {}), mode: "mcp" },
  };
  const result = await runTool(tool, runCtx, parsed.data);
  if (result?.error || result?.redo) return { error: String(result.summary || result.error).slice(0, 400) };
  const card = result?.confirmation?.id ? result.confirmation : null;
  const draft = result?.draft ? { ...result.draft, source: "inbox", sourceName: who(clientName) } : null;
  if (!card && !draft) return { error: "결과로 카드를 만들지 못했습니다." };
  const append = deps.append || appendAlterTurnOrStartNew;
  const saved = await append({
    academyId: ctx.academyId,
    userId: ctx.user._id,
    seasonId: ctx.seasonId,
    conversationId: request.conversationId || null,
    userMessage: null,
    assistantMessage: returnedMessage(request, clientName, Boolean(card)),
    ...(card ? { confirmation: card } : {}),
    ...(draft ? { draft } : {}),
    activate: false,
  });
  const id = String(saved?.conversation?._id || "");
  return {
    summary: card ? "확인 카드를 선생님의 Alter 대화에 놓았습니다. 선생님이 확인을 눌러야 저장됩니다." : "문서 초안을 선생님의 Alter 대화에 놓았습니다.",
    path: id ? `/alter/open/${encodeURIComponent(id)}` : "",
    ...(card ? { cardId: String(card.id) } : {}),
  };
};
