/**
 * 턴 살핌(probe). 한 턴이 어느 길로 갔는지 구조만 남긴다: 받은 기록에 앞 문서 표시가 있었는가, 앞 글 문서를 찾았는가,
 * 서버가 대화에서 웹 앱을 읽었는가(몇 판인지),
 * 모델이 어떤 도구를 얼마 길이의 인자로 불렀는가, 도구가 돌려보냈는가, 응답이 출력 한도에서 끊겼는가,
 * 마지막 초안은 도구가 만들었는가 후처리가 만들었는가.
 *
 * 왜: 2026-12-19 시험 서버에서 웹 앱 후속 요청("성경 66권 체크표도 있어야해")이 세 번 고친 뒤에도 일반 문서가 됐다.
 * 세 번 모두 코드를 읽고 짐작해 고쳤고 실제 턴 기록이 없었다. 이 살핌이 측정(done.probe)과 턴 기록(감사 로그)에 남는다.
 * 사용자 글·모델 글·문서 제목·본문은 싣지 않는다. 숫자·도구 이름·짧은 꼬리표만 싣는다(측정 로그는 공개다).
 */
import { hasDocMark, hasWebDocMark } from "./draftEdit.js";
import { webPageFrom } from "./webPage.js";
import { priorWebAppOf } from "./webApp.js";

const LIMIT = 12;
const tag = (value, max = 32) => String(value || "").replace(/[^A-Za-z0-9_:.-]/g, "").slice(0, max);
const count = (value) => (Number.isFinite(Number(value)) ? Math.max(0, Math.round(Number(value))) : 0);

/** 받은 기록에 든 앞 문서 표시. 마지막 표시 줄의 길이는 서버가 자른 뒤의 길이다(services/alterAgent.js). */
export const historyFacts = (history) => {
  const rows = Array.isArray(history) ? history : [];
  let docMarks = 0;
  let webMarks = 0;
  let lastMarkChars = 0;
  for (const row of rows) {
    const text = row?.role === "assistant" ? String(row.content || "") : "";
    if (!hasDocMark(text)) continue;
    docMarks += 1;
    if (hasWebDocMark(text)) webMarks += 1;
    lastMarkChars = text.length;
  }
  return { rows: rows.length, docMarks, webMarks, lastMarkChars };
};

/** 도구 호출 하나: 이름, 인자 길이, 본문이 HTML 페이지인가, 제목이 앞 문서와 같은가. */
const callFacts = (call, priorTitle) => {
  const args = call?.arguments && typeof call.arguments === "object" ? call.arguments : call?.args && typeof call.args === "object" ? call.args : {};
  let chars = 0;
  try {
    chars = JSON.stringify(args).length;
  } catch {
    chars = 0;
  }
  const content = typeof args.content === "string" ? args.content : typeof args.html === "string" ? args.html : "";
  return {
    name: tag(call?.name, 64),
    chars,
    ...(content ? { page: Boolean(webPageFrom(content)) } : {}),
    ...(Array.isArray(args.edits) ? { edits: args.edits.length } : {}),
    ...(priorTitle && typeof args.title === "string" ? { sameTitle: args.title.replace(/\s+/g, "") === priorTitle.replace(/\s+/g, "") } : {}),
  };
};

const draftFacts = (draft) =>
  draft && typeof draft === "object"
    ? {
        kind: tag(draft.kind),
        docType: tag(draft.docType || ""),
        version: count(draft.version) || 1,
        chars: String(draft.content || draft.description || "").length,
      }
    : null;

const CHECK_OPEN = '<alter_check name="';
/** 답을 되돌린 점검(agent/finalChecks.js checkBlock)의 이름과 거기 적힌 도구 이름. 「_read:search_product_guide」 꼴. 글은 담지 않는다. */
const checkOf = (messages) => {
  const last = Array.isArray(messages) ? messages[messages.length - 1]?.content : "";
  const at = typeof last === "string" ? last.indexOf(CHECK_OPEN) : -1;
  if (at < 0) return "";
  const block = last.slice(at + CHECK_OPEN.length);
  const named = block.match(/[a-z]+(?:_[a-z]+)+/g) || [];
  return tag([block.slice(0, block.indexOf('"')), ...new Set(named.filter((name) => name !== "alter_check"))].slice(0, 4).join(":"), 120);
};

/**
 * 한 턴의 살핌. generate와 onEvent를 감싸 고리 밖에서 본다(고리 코드 services/alterAgentProtocol.js는 그대로).
 * loopDone은 후처리 전 고리 결과를 받아 그대로 돌려주고, result는 후처리 뒤 마지막 결과로 살핌을 만든다.
 */
export const createTurnProbe = ({ history, priorDoc, ctx } = {}) => {
  const webApp = priorWebAppOf(ctx);
  const priorTitle = String(webApp?.title || priorDoc?.title || "");
  const calls = [];
  const tools = [];
  const finishes = [];
  const checks = [];
  let loopDraft = null;
  return {
    wrap: (generate) => async (turn) => {
      const check = checkOf(turn?.messages);
      if (check) checks.push(check);
      const out = await generate(turn);
      finishes.push(tag(out?.finish || (out?.toolCalls?.length ? "tool_calls" : "stop"), 24));
      for (const call of Array.isArray(out?.toolCalls) ? out.toolCalls : []) calls.push(callFacts(call, priorTitle));
      return out;
    },
    listen: (onEvent) => (type, data) => {
      if (type === "tool" && (data?.status === "done" || data?.status === "error") && data?.name) {
        const code = data.code ? (/^[A-Z_]{2,40}$/.test(String(data.code)) ? String(data.code) : "redo") : "";
        tools.push({ name: tag(data.name, 64), status: data.status, ...(code ? { code } : {}) });
      }
      return typeof onEvent === "function" ? onEvent(type, data) : undefined;
    },
    loopDone: (result) => {
      loopDraft = draftFacts(result?.draft);
      return result;
    },
    result: (result) => {
      const draft = draftFacts(result?.draft);
      return {
        history: historyFacts(history),
        prior: priorDoc ? { found: true, chars: String(priorDoc.content || "").length } : { found: false },
        app: webApp ? { found: true, version: count(webApp.version) || 1, chars: String(webApp.html || "").length } : { found: false },
        calls: calls.slice(0, LIMIT),
        tools: tools.slice(0, LIMIT),
        finishes: finishes.slice(0, LIMIT),
        checks: checks.slice(0, LIMIT),
        loopDraft,
        draft,
        // 마지막 초안을 누가 만들었나: 고리(도구) 그대로, 후처리가 바꾸거나 만듦, 초안 없음.
        from: !draft ? "none" : loopDraft && loopDraft.docType === draft.docType && loopDraft.version === draft.version ? "loop" : "post",
      };
    },
  };
};

/** 감사 로그에 남길 꼴로 다시 줄인다(auditRetention.js). 모양이 다르면 버린다. */
export const cleanProbe = (probe) => {
  if (!probe || typeof probe !== "object") return null;
  const list = (rows, pick) => (Array.isArray(rows) ? rows.slice(0, LIMIT).map(pick) : []);
  const h = probe.history || {};
  const p = probe.prior || {};
  const d = (one) => (one ? { kind: tag(one.kind), docType: tag(one.docType), version: count(one.version), chars: count(one.chars) } : null);
  return {
    history: { rows: count(h.rows), docMarks: count(h.docMarks), webMarks: count(h.webMarks), lastMarkChars: count(h.lastMarkChars) },
    prior: p.found ? { found: true, chars: count(p.chars) } : { found: false },
    app: probe.app?.found ? { found: true, version: count(probe.app.version), chars: count(probe.app.chars) } : { found: false },
    calls: list(probe.calls, (c) => ({ name: tag(c?.name, 64), chars: count(c?.chars), ...(typeof c?.page === "boolean" ? { page: c.page } : {}), ...(Number.isFinite(c?.edits) ? { edits: count(c.edits) } : {}), ...(typeof c?.sameTitle === "boolean" ? { sameTitle: c.sameTitle } : {}) })),
    tools: list(probe.tools, (t) => ({ name: tag(t?.name, 64), status: tag(t?.status, 8), ...(t?.code ? { code: tag(t.code, 40) } : {}) })),
    finishes: list(probe.finishes, (f) => tag(f, 24)),
    ...(probe.checks?.length ? { checks: list(probe.checks, (c) => tag(c, 120)) } : {}),
    loopDraft: d(probe.loopDraft),
    draft: d(probe.draft),
    from: ["loop", "post", "none"].includes(probe.from) ? probe.from : "none",
  };
};

/** 측정 요약 한 줄(공개 로그). 예: "기록 웹1 · 앞문서 웹1판 · write_document(html) 돌려보냄 · 끊김0 · 초안 general 1판(post)". */
export const probeLine = (probe) => {
  const p = cleanProbe(probe);
  if (!p) return "살핌 없음";
  const calls = p.calls.map((c) => `${c.name}(${c.chars}자${c.page === true ? ",html" : c.page === false ? ",글" : ""}${Number.isFinite(c.edits) ? `,바꿀곳${c.edits}` : ""}${c.sameTitle === false ? ",제목다름" : ""})`).join("+") || "도구없음";
  const sent = p.tools.filter((t) => t.code).map((t) => `${t.name}:${t.code}`).join(",");
  const cut = p.finishes.filter((f) => f === "length").length;
  const prior = [p.app.found ? `앱 ${p.app.version}판(${p.app.chars}자)` : "앱 없음", p.prior.found ? `앞글문서(${p.prior.chars}자)` : ""].filter(Boolean).join("·");
  const draft = p.draft ? `초안 ${p.draft.docType || p.draft.kind} ${p.draft.version}판(${p.from})` : "초안 없음";
  return [`기록 표시${p.history.docMarks}·웹${p.history.webMarks}(${p.history.lastMarkChars}자)`, prior, calls, sent ? `돌려보냄 ${sent}` : "", p.checks ? `점검 ${p.checks.join(",")}` : "", `끊김${cut}`, draft].filter(Boolean).join(" · ");
};
