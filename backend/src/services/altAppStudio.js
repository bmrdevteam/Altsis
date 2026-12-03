/**
 * 앱 스튜디오 Alter 스킬.
 * 학교 기본 모델을 쓰고, 요청에 모델이 있으면 그 값을 그대로 연다.
 * ALT_APP_STUDIO_MOCK=1 이면 키 없이 예시 앱을 돌려준다.
 */
import { sanitizeCollectionName, sanitizeFields } from "./altAppPolicy.js";
import { generateText, resolveModel, resolveProvider } from "./aiProvider.js";
import { assertAiUserQuota } from "./aiUsageQuota.js";
import { logAIUsage } from "./aiUsage.js";
import { maskSensitiveObject } from "./aiSafety.js";
import {
  applyMockEdit,
  applyAppChrome,
  cannedDraft,
  ensureFullHeight,
  isPlaceholderHtml,
  pickCannedKind,
} from "./altAppCanned.js";
import { stampPolicyAttributes } from "./altAppCapabilities.js";
import {
  checkAppHtml,
  renderRepairHint,
  renderTeacherReply,
  toStoredCheck,
} from "./altAppCheck.js";
import { buildAlterSystem, EDIT_INPUT_MAX_CHARS, RULES_VERSION } from "./altAppRules.js";
import { renderPlanSpec } from "./altAppPlan.js";

export const GENERIC_APP_SUGGESTIONS = [
  "글자를 더 크게 해 줘",
  "버튼을 더 잘 보이게 해 줘",
  "휴대폰에서도 한 화면에 들어오게 해 줘",
];

function normalizeIdList(raw) {
  if (!Array.isArray(raw)) return [];
  const items = [];
  for (const item of raw) {
    const id = String(item || "").trim().toLowerCase();
    if (!/^[a-z0-9-]{2,32}$/.test(id) || items.includes(id)) continue;
    items.push(id);
  }
  return items.slice(0, 12);
}

export function normalizeChanges(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => String(item || "").trim())
    .filter(Boolean)
    .slice(0, 4)
    .map((item) => item.slice(0, 160));
}

export function replyFromChanges(changes, fallback = "") {
  const lines = normalizeChanges(changes);
  if (!lines.length) return String(fallback || "").trim();
  return lines.slice(0, 2).join(" ");
}

export function normalizeSuggestions(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => String(item || "").trim())
    .filter(Boolean)
    .slice(0, 3)
    .map((item) => item.slice(0, 80));
}

export const APP_DRAFT_SKILL = "app-draft";
export const APP_EDIT_SKILL = "app-edit";

export function isAppStudioMock() {
  return String(process.env.ALT_APP_STUDIO_MOCK || "") === "1";
}

function fail(status, message, code) {
  const error = new Error(message);
  error.status = status;
  error.code = code || "VALIDATION";
  return error;
}

function safeJson(text) {
  try {
    return JSON.parse(String(text || "").trim());
  } catch {
    return null;
  }
}

function normalizeNeeds(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const item of raw.slice(0, 5)) {
    try {
      const name = sanitizeCollectionName(item?.name);
      out.push({
        name,
        label: String(item?.label || name).slice(0, 80),
        fields: sanitizeFields(item?.fields),
      });
    } catch {
      // 깨진 기록 칸은 버리고 화면은 살린다.
    }
  }
  return out;
}

function normalizeShare(raw) {
  const whoCanSubmit = raw?.whoCanSubmit === "staff" ? "staff" : "members";
  const whoCanSee = raw?.whoCanSee === "all" ? "all" : "own";
  return { whoCanSubmit, whoCanSee };
}

function normalizeCapabilities(raw) {
  const list = Array.isArray(raw) ? raw.map((item) => String(item)) : [];
  return list.filter((item) => item === "members" || item === "ai" || item === "context");
}

export function parseAppStudioResponse(text) {
  const raw = String(text || "");
  const htmlBlock = raw.match(/<<<HTML>>>([\s\S]*?)<<<END>>>/i);
  const metaBlock = raw.match(/<<<META>>>([\s\S]*?)<<<HTML>>>/i);
  let source = null;
  let fellBack = false;
  if (htmlBlock) {
    source = { ...(safeJson(metaBlock?.[1]) || {}), html: htmlBlock[1].trim() };
  } else {
    const jsonBlock = raw.match(/<<<JSON>>>([\s\S]*?)<<<END>>>/i);
    source = jsonBlock ? safeJson(jsonBlock[1]) : null;
    if (!source) {
      const start = raw.search(/<!doctype html|<html/i);
      if (start >= 0) {
        source = { html: raw.slice(start).trim() };
        fellBack = true;
      }
    }
  }
  if (!source || typeof source !== "object") return null;
  const html = String(source.html || "").trim();
  if (!html) return null;
  const truncated = fellBack || !/<<<END>>>/i.test(raw) || !/<\/html>/i.test(html);
  return {
    title: String(source.title || "").slice(0, 120),
    description: String(source.description || "").slice(0, 2000),
    reply: String(source.reply || "화면을 만들었습니다. 오른쪽에서 확인해 주세요.").slice(0, 500),
    html,
    dataNeeds: normalizeNeeds(source.dataNeeds),
    capabilities: normalizeCapabilities(source.capabilities),
    libs: normalizeIdList(source.libs),
    permissions: normalizeIdList(source.permissions),
    providers: normalizeIdList(source.providers),
    share: normalizeShare(source.share),
    suggestions: normalizeSuggestions(source.suggestions),
    changes: normalizeChanges(source.changes),
    truncated,
  };
}

function emptyDraft(html, extra = {}) {
  return {
    title: "",
    description: "",
    reply: "",
    html: String(html || ""),
    dataNeeds: [],
    capabilities: [],
    libs: [],
    permissions: [],
    providers: [],
    share: null,
    suggestions: [],
    changes: [],
    keepMeta: true,
    ...extra,
  };
}

function formatFailure(error) {
  return [{
    rule: "html-incomplete",
    line: 0,
    message: "화면 형식을 읽지 못했습니다. META, HTML, 끝 표시를 모두 갖춘 문서여야 합니다.",
    fix: "같은 형식으로 끝까지 다시 출력하세요.",
    messageEn: error?.message || "The output was not a complete META/HTML/END document.",
    fixEn: "Output <<<META>>>, <<<HTML>>>, and <<<END>>>, and end the HTML with </html>.",
    blocking: true,
  }];
}

function withCapabilities(draft, reviewed) {
  const caps = new Set(Array.isArray(draft.capabilities) ? draft.capabilities : []);
  if (reviewed?.needsMembers) caps.add("members");
  if (reviewed?.needsAi) caps.add("ai");
  return [...caps];
}

function reviewDraft(draft, message) {
  let html = String(draft?.html || "");
  const checked = checkAppHtml(html, {
    collections: draft?.keepMeta ? null : (draft?.dataNeeds || []),
    truncated: !!draft?.truncated,
  });
  html = checked.html;
  html = ensureFullHeight(html);
  html = stampPolicyAttributes(html, draft || {});
  if (!/data-theme=/.test(html)) {
    const accent = /퀴즈|문제/.test(message)
      ? "cyan"
      : /투표/.test(message)
        ? "coral"
        : /실험/.test(message)
          ? "green"
          : "yellow";
    html = applyAppChrome(html, { theme: "bmr", accent });
  }
  return { ...checked, html };
}

function finishDraft(draft, reviewed) {
  const next = {
    ...draft,
    html: reviewed.html,
    capabilities: withCapabilities(draft, reviewed),
    check: toStoredCheck(reviewed),
    rejected: false,
    keptPrevious: false,
  };
  next.changes = normalizeChanges(next.changes);
  if (next.changes.length) {
    next.reply = replyFromChanges(next.changes, next.reply).slice(0, 500);
  }
  if (!normalizeSuggestions(next.suggestions).length) {
    next.suggestions = GENERIC_APP_SUGGESTIONS;
  }
  return next;
}

function rejectDraft(previousHtml, errors) {
  const list = errors?.length ? errors : formatFailure();
  return emptyDraft(previousHtml, {
    rejected: true,
    keptPrevious: true,
    reply: renderTeacherReply(list).slice(0, 2000),
    check: toStoredCheck({ errors: list, warnings: [], rulesVersion: RULES_VERSION }),
  });
}

function mockDraft(message, currentHtml, mode) {
  if (mode === "edit" && currentHtml && !isPlaceholderHtml(currentHtml)) {
    const edited = applyMockEdit(currentHtml, message);
    return {
      title: "",
      description: "",
      reply: edited.reply,
      html: edited.html,
      dataNeeds: [],
      capabilities: [],
      share: null,
      suggestions: GENERIC_APP_SUGGESTIONS,
      changes: edited.changes || [],
      keepMeta: true,
    };
  }
  return cannedDraft(pickCannedKind(message));
}

function buildPrompt({ message, currentHtml, mode, repairError, planText }) {
  const task = mode === "edit"
    ? "기존 화면을 요청대로만 고친 완성본을 다시 출력하세요. 요청하지 않은 문구는 유지하세요."
    : "요청에 맞는 새 앱 한 개를 만드세요.";
  const plan = String(planText || "").trim();
  return `${task}
${repairError ? `이전 출력이 거절되었습니다. 이유:\n${repairError}\n같은 형식으로 한 번만 다시 출력하세요.` : ""}
${plan ? `\nConfirmed plan. Use these collection and field names exactly:\n${plan.slice(0, 4000)}\n` : ""}

요청:
${String(message || "").slice(0, 4000)}

현재 화면:
${String(currentHtml || "").slice(0, EDIT_INPUT_MAX_CHARS) || "(없음)"}

출력 형식:
<<<META>>>
{"title":"","description":"","reply":"바뀐 내용을 1-2문장으로","changes":["화면 맨 아래에 확인 칸을 넣었습니다."],"suggestions":["글자를 더 크게 해 줘","버튼을 더 잘 보이게 해 줘","여백을 줄여 줘"],"dataNeeds":[{"name":"entries","label":"기록","fields":[{"key":"title","label":"제목","type":"string","required":true}]}],"capabilities":[],"libs":["icons","chart"],"permissions":[],"providers":[],"share":{"whoCanSubmit":"members","whoCanSee":"own"}}
<<<HTML>>>
<!DOCTYPE html>
<html lang="ko"><head><meta charset="utf-8"></head><body></body></html>
<<<END>>>`;
}

/**
 * 모델 호출은 최대 두 번이다. 자동으로 고칠 수 있는 선언은 호출 전에 고친다.
 * 그래도 차단 규칙이 남으면 힌트를 넣어 한 번만 다시 만든다.
 * 두 번째도 실패하면 실패한 화면은 버리고 이전 화면과 이유를 돌려준다.
 */
export async function generateAppDraft({ message, currentHtml = "", mode = "draft", generate, collections } = {}) {
  const locked = normalizeNeeds(collections);
  if (String(currentHtml || "").length > EDIT_INPUT_MAX_CHARS) {
    return rejectDraft(currentHtml, [{
      rule: "size-soft",
      line: 0,
      message: "화면이 너무 커서 잘라 고치면 깨집니다. 화면을 나누거나 줄인 뒤 다시 요청해 주세요.",
      fix: "화면을 나눈 뒤 다시 요청해 주세요.",
      messageEn: "The current page is too long to edit without cutting it.",
      fixEn: "Split or shorten the page, then ask again.",
      blocking: true,
    }]);
  }
  const useModel = typeof generate === "function";
  const produce = async (repairError) => {
    if (!useModel) return mockDraft(message, currentHtml, mode);
    const text = await generate(repairError);
    const parsed = parseAppStudioResponse(text);
    if (!parsed) throw fail(502, "화면 형식을 읽지 못했습니다.");
    return parsed;
  };
  const attempt = async (repairError) => {
    const draft = await produce(repairError);
    if (locked.length) {
      draft.dataNeeds = locked;
      draft.keepMeta = false;
    }
    return { draft, reviewed: reviewDraft(draft, message) };
  };

  let first = null;
  let firstErrors = null;
  try {
    first = await attempt(null);
    if (first.reviewed.errors.length) firstErrors = first.reviewed.errors;
  } catch (error) {
    firstErrors = formatFailure(error);
  }
  if (!firstErrors) return finishDraft(first.draft, first.reviewed);
  if (!useModel) return rejectDraft(currentHtml, firstErrors);

  let second = null;
  try {
    second = await attempt(renderRepairHint(firstErrors));
  } catch (error) {
    return rejectDraft(currentHtml, formatFailure(error));
  }
  if (second.reviewed.errors.length) return rejectDraft(currentHtml, second.reviewed.errors);
  return finishDraft(second.draft, second.reviewed);
}

export function buildAskContext(records) {
  return (records || []).map((record) => ({
    createdAt: record.createdAt || null,
    fields: maskSensitiveObject(record.data || {}),
  }));
}

export function mockAskAnswer(prompt, packed) {
  const count = packed?.length || 0;
  const bits = [];
  for (const row of packed || []) {
    const values = Object.values(row.fields || {}).filter((value) => typeof value === "string" && value.trim());
    if (values[0]) bits.push(values[0]);
  }
  const sample = bits.slice(0, 3).join(", ");
  return `내가 남긴 내용 ${count}건만 보고 답합니다.${sample ? ` ${sample}.` : ""} ${String(prompt || "").slice(0, 80)}`;
}

export async function runAppStudioTurn({
  academyId,
  user,
  academy,
  message,
  currentHtml = "",
  mode = "draft",
  model = "",
  collections,
  plan,
}) {
  const planText = plan ? renderPlanSpec(plan) : "";
  const text = String(message || "").trim();
  if (!text) throw fail(400, "어떤 앱인지 적어 주세요.");
  const mocked = isAppStudioMock() || !academy?.aiApiKey;
  if (!isAppStudioMock() && !academy?.aiApiKey) {
    throw fail(400, "AI 연결이 없습니다. 데모를 보려면 서버에 ALT_APP_STUDIO_MOCK=1 을 설정해 주세요.");
  }

  if (mocked && isAppStudioMock()) {
    const draft = await generateAppDraft({ message: text, currentHtml, mode, collections, plan });
    return { ...draft, mocked: true, modelName: "mock", tokenUsage: null };
  }

  await assertAiUserQuota(academyId, user, academy);
  const provider = resolveProvider(academy.aiProvider);
  const modelName = resolveModel(provider, String(model || "").trim() || academy.aiModel);
  let tokenUsage = null;
  const feature = mode === "edit" ? "app_edit" : "app_draft";
  try {
    const draft = await generateAppDraft({
      message: text,
      currentHtml,
      mode,
      collections,
      generate: async (repairError) => {
        const generated = await generateText({
          provider,
          apiKey: academy.aiApiKey,
          model: modelName,
          systemInstruction: buildAlterSystem(text),
          messages: [{ role: "user", content: buildPrompt({ message: text, currentHtml, mode, repairError, planText }) }],
          temperature: 0.4,
          maxTokens: 16384,
        });
        tokenUsage = generated.tokenUsage || tokenUsage;
        return generated.text || "";
      },
    });
    if (draft.keptPrevious) {
      await logAIUsage(academyId, {
        user,
        provider,
        model: modelName,
        feature,
        success: false,
        errorCode: "APP_CHECK",
        tokenUsage,
      });
      return { ...draft, mocked: false, modelName, tokenUsage };
    }
    await logAIUsage(academyId, {
      user,
      provider,
      model: modelName,
      feature,
      success: true,
      tokenUsage,
    });
    return { ...draft, mocked: false, modelName, tokenUsage };
  } catch (error) {
    await logAIUsage(academyId, {
      user,
      provider,
      model: modelName,
      feature,
      success: false,
      errorCode: error.code || "GENERATION_FAILED",
      tokenUsage,
    });
    throw error;
  }
}

export async function answerAppQuestion({ academyId, user, academy, prompt, packed, model = "" }) {
  const question = String(prompt || "").trim().slice(0, 2000);
  if (!question) throw fail(400, "물어볼 내용을 적어 주세요.");
  if (isAppStudioMock() || !academy?.aiApiKey) {
    if (!isAppStudioMock()) {
      throw fail(400, "AI 연결이 없습니다.");
    }
    return { text: mockAskAnswer(question, packed), mocked: true };
  }
  await assertAiUserQuota(academyId, user, academy);
  const provider = resolveProvider(academy.aiProvider);
  const modelName = resolveModel(provider, String(model || "").trim() || academy.aiModel);
  try {
    const generated = await generateText({
      provider,
      apiKey: academy.aiApiKey,
      model: modelName,
      systemInstruction: "학교 앱 도우미입니다. 제공된 본인 기록만 근거로 짧게 한국어로 답하세요. 다른 사람 정보와 민감정보는 쓰지 마세요.",
      messages: [{
        role: "user",
        content: `질문: ${question}\n\n내 기록:\n${JSON.stringify(packed).slice(0, 20000)}`,
      }],
      temperature: 0.3,
      maxTokens: 1024,
    });
    await logAIUsage(academyId, {
      user,
      provider,
      model: modelName,
      feature: "app_ask",
      success: true,
      tokenUsage: generated.tokenUsage,
    });
    return { text: String(generated.text || "").trim() || "답변을 만들지 못했습니다.", mocked: false };
  } catch (error) {
    await logAIUsage(academyId, {
      user,
      provider,
      model: modelName,
      feature: "app_ask",
      success: false,
      errorCode: error.code || "GENERATION_FAILED",
    });
    throw error;
  }
}

export async function executeAppStudioSkill({
  academyId,
  user,
  academy,
  message,
  context = {},
  mode,
}) {
  const resolvedMode = mode || (context.currentHtml && !isPlaceholderHtml(context.currentHtml) ? "edit" : "draft");
  const result = await runAppStudioTurn({
    academyId,
    user,
    academy,
    message,
    currentHtml: context.currentHtml || "",
    mode: resolvedMode,
    model: context.model || "",
  });
  return {
    skill: resolvedMode === "edit" ? APP_EDIT_SKILL : APP_DRAFT_SKILL,
    provider: result.mocked ? "mock" : resolveProvider(academy?.aiProvider),
    modelName: result.modelName,
    tokenUsage: result.tokenUsage,
    text: result.reply,
    draft: {
      kind: "app",
      mode: resolvedMode,
      title: result.title,
      description: result.description,
      html: result.html,
      dataNeeds: result.dataNeeds,
      capabilities: result.capabilities,
      share: result.share,
      keepMeta: !!result.keepMeta,
      mocked: !!result.mocked,
      check: result.check || null,
      rejected: !!result.rejected,
      keptPrevious: !!result.keptPrevious,
    },
  };
}
