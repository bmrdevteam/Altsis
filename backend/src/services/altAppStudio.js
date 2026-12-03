/**
 * 앱 스튜디오 Alter 스킬.
 * 학교 기본 모델을 쓰고, 요청에 모델이 있으면 그 값을 그대로 연다.
 * ALT_APP_STUDIO_MOCK=1 이면 키 없이 예시 앱을 돌려준다.
 */
import { validateHtml } from "./altAppPackage.js";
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
  if (htmlBlock) {
    source = { ...(safeJson(metaBlock?.[1]) || {}), html: htmlBlock[1].trim() };
  } else {
    const jsonBlock = raw.match(/<<<JSON>>>([\s\S]*?)<<<END>>>/i);
    source = jsonBlock ? safeJson(jsonBlock[1]) : null;
    if (!source) {
      const start = raw.search(/<!doctype html|<html/i);
      if (start >= 0) source = { html: raw.slice(start).trim() };
    }
  }
  if (!source || typeof source !== "object") return null;
  const html = String(source.html || "").trim();
  if (!html) return null;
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
  };
}

function inspectHtml(html) {
  try {
    return { ok: true, html: validateHtml(html) };
  } catch (error) {
    return { ok: false, error: error.message || "화면을 확인하지 못했습니다." };
  }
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

const SYSTEM = `You are Alter, a school app builder. Output one single-file HTML app and nothing else the teacher must edit by hand.
The page uses window.altsis only:
- altsis.auth.getUser()
- altsis.context() -> { user: { name, role }, app: { title }, board: { name } }
- altsis.members() -> { members: [{ name, role }] } only if capabilities includes "members"
- altsis.ai.ask(prompt) -> { text } only if capabilities includes "ai"
- altsis.from(name).select() -> { records: [{ _id, data, createdByName, createdAt }] }
- altsis.from(name).insert(data) -> { record }
- altsis.camera.capture() -> { fileId } only with data-permissions="camera"
- altsis.geo.current() -> { latitude, longitude } only with data-permissions="geolocation". One reading, not a watch.
- altsis.api.fetch("weather"|"air"|"holidays", params) only with data-providers. Never call fetch() yourself.
- altsis.notify(userIds or "me" or "board-members", message). board-members is teacher-only.
- altsis.remind({ title, at, repeat: "once"|"daily" })
No external script src, no network URLs inside script tags, no secrets.
The platform injects self-hosted libraries from data-libs. Ready: icons, chart, three. Only when needed: confetti, katex, highlight, leaflet.
Use <i data-lucide="book-open"></i> for icons. Do not use emoji.
If the app summarizes records, draw new Chart on a canvas and include chart in data-libs.
If the teacher asks for 3D, use THREE and include three in data-libs.
Put the same lists on the html tag: data-libs, data-permissions, data-providers. Also return them in META as libs, permissions, providers.
Collection names are lowercase snake. Field types are string, number, boolean, date.
Write the page in Korean for students.
Show every date as YYYY.MM.DD in a text field with that placeholder. Do not use input type=date.
If a chart has no records, show the empty class text 아직 기록이 없어요 and do not draw an empty chart.
The platform injects stylesheet id bmr-ui. Do not write a new design system and do not use ad-hoc colors.
Set <html lang="ko" data-theme="bmr" data-accent="yellow|cyan|coral|green|purple">. If the teacher did not name a theme, use bmr and pick the accent that fits the app.
Use these classes: page, stack, card, lead, muted, btn btn-primary, btn btn-secondary, btn btn-danger, badge, empty, toast, skeleton, tabs, row.
Include an empty state, a loading line (skeleton), and show errors in #status.toast.
Mobile first. From 860px, .stack may be two columns. Fill the screen with min-height 100dvh. No fixed small max-width.
Also return suggestions: three short Korean edit requests that fit THIS app.
On an edit, return changes: one or two short Korean sentences saying what changed and where on the screen.`;

function buildPrompt({ message, currentHtml, mode, repairError }) {
  const task = mode === "edit"
    ? "기존 화면을 요청대로만 고친 완성본을 다시 출력하세요. 요청하지 않은 문구는 유지하세요."
    : "요청에 맞는 새 앱 한 개를 만드세요.";
  return `${task}
${repairError ? `이전 출력이 거절되었습니다. 이유: ${repairError}. 같은 형식으로 한 번만 다시 출력하세요.` : ""}

요청:
${String(message || "").slice(0, 4000)}

현재 화면:
${String(currentHtml || "").slice(0, 120000) || "(없음)"}

출력 형식:
<<<META>>>
{"title":"","description":"","reply":"바뀐 내용을 1-2문장으로","changes":["화면 맨 아래에 확인 칸을 넣었습니다."],"suggestions":["글자를 더 크게 해 줘","버튼을 더 잘 보이게 해 줘","여백을 줄여 줘"],"dataNeeds":[{"name":"entries","label":"기록","fields":[{"key":"title","label":"제목","type":"string","required":true}]}],"capabilities":[],"libs":["icons","chart"],"permissions":[],"providers":[],"share":{"whoCanSubmit":"members","whoCanSee":"own"}}
<<<HTML>>>
<!DOCTYPE html>
<html lang="ko"><head><meta charset="utf-8"></head><body></body></html>
<<<END>>>`;
}

/**
 * 모델 호출은 최대 두 번이다. 형식이나 화면 검사가 실패하면 한 번만 고친다.
 */
export async function generateAppDraft({ message, currentHtml = "", mode = "draft", generate } = {}) {
  const useModel = typeof generate === "function";
  const produce = async (repairError) => {
    if (!useModel) return mockDraft(message, currentHtml, mode);
    const text = await generate(repairError);
    const parsed = parseAppStudioResponse(text);
    if (!parsed) throw fail(502, "화면 형식을 읽지 못했습니다.");
    return parsed;
  };

  let draft = null;
  let repairReason = "";
  try {
    draft = await produce(null);
    const check = inspectHtml(draft.html);
    if (!check.ok) repairReason = check.error;
    else draft.html = check.html;
  } catch (error) {
    repairReason = error.message || "화면 형식을 읽지 못했습니다.";
  }

  if (repairReason) {
    if (!useModel) throw fail(400, "화면을 만들지 못했습니다. 다시 요청해 주세요.");
    draft = await produce(repairReason);
    const check = inspectHtml(draft.html);
    if (!check.ok) throw fail(400, "화면을 만들지 못했습니다. 다시 요청해 주세요.");
    draft.html = check.html;
  }
  draft.html = ensureFullHeight(draft.html);
  draft.html = stampPolicyAttributes(draft.html, draft);
  if (!/data-theme=/.test(draft.html)) {
    const accent = /퀴즈|문제/.test(message)
      ? "cyan"
      : /투표/.test(message)
        ? "coral"
        : /실험/.test(message)
          ? "green"
          : "yellow";
    draft.html = applyAppChrome(draft.html, { theme: "bmr", accent });
  }
  draft.changes = normalizeChanges(draft.changes);
  if (draft.changes.length) {
    draft.reply = replyFromChanges(draft.changes, draft.reply).slice(0, 500);
  }
  if (!normalizeSuggestions(draft.suggestions).length) {
    draft.suggestions = GENERIC_APP_SUGGESTIONS;
  }
  return draft;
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
}) {
  const text = String(message || "").trim();
  if (!text) throw fail(400, "어떤 앱인지 적어 주세요.");
  const mocked = isAppStudioMock() || !academy?.aiApiKey;
  if (!isAppStudioMock() && !academy?.aiApiKey) {
    throw fail(400, "AI 연결이 없습니다. 데모를 보려면 서버에 ALT_APP_STUDIO_MOCK=1 을 설정해 주세요.");
  }

  if (mocked && isAppStudioMock()) {
    const draft = await generateAppDraft({ message: text, currentHtml, mode });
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
      generate: async (repairError) => {
        const generated = await generateText({
          provider,
          apiKey: academy.aiApiKey,
          model: modelName,
          systemInstruction: SYSTEM,
          messages: [{ role: "user", content: buildPrompt({ message: text, currentHtml, mode, repairError }) }],
          temperature: 0.4,
          maxTokens: 16384,
        });
        tokenUsage = generated.tokenUsage || tokenUsage;
        return generated.text || "";
      },
    });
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
    },
  };
}
