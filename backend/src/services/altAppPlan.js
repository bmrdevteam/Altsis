/**
 * 화면을 만들기 전에 계획을 정한다.
 * 계획 턴은 짧은 프롬프트만 쓰고 HTML을 만들지 않는다.
 */
import { CANNED_APPS, isPlaceholderHtml, pickCannedKind } from "./altAppCanned.js";
import { sanitizeCollectionName, sanitizeFields } from "./altAppPolicy.js";
import { generateText, resolveModel, resolveProvider } from "./aiProvider.js";
import { assertAiUserQuota } from "./aiUsageQuota.js";
import { logAIUsage } from "./aiUsage.js";

function isPlanMock() {
  return String(process.env.ALT_APP_STUDIO_MOCK || "") === "1";
}

export const PLAN_MAX_TOKENS = 800;

const PLAN_SYSTEM = `You are Alter, planning a school app before any screen is built.
Do not write HTML, CSS, or JavaScript.
Ask at most two short questions, or propose 2 or 3 plans. Never both a long interview and a pile of plans.
Write reply, questions, titles, purposes, screen text, and interactions in Korean.
Keep JSON keys in English.
Return only this envelope:
<<<PLAN>>>
{"reply":"","questions":[],"proposals":[{"id":"","title":"","purpose":"","audience":"","screens":[{"name":"","summary":""}],"collections":[{"name":"entries","label":"","fields":[{"key":"title","label":"","type":"string","required":true}]}],"capabilities":[],"policyTemplate":"submission","interactions":[""]}]}
<<<END>>>
capabilities may include only "context", "members", and "ai".
policyTemplate is submission, shared, or dashboard.
Collection names are lowercase snake_case. Field types are string, number, boolean, date, file, or relation.`;

const VISUAL_RE = /글자|크기|색|버튼|여백|크게|작게|아이콘|폰트|간격|둥글|굵게|테마/;
const STRUCTURAL_RE = /기록|필드|칸|화면|권한|멤버|컬렉션|항목|저장할|누가 보|추가|빼 ?줘|삭제/;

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

function cleanLines(raw, limit, max) {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => String(item || "").trim())
    .filter(Boolean)
    .slice(0, limit)
    .map((item) => item.slice(0, max));
}

function normalizeFields(raw) {
  const fields = (Array.isArray(raw) ? raw : []).slice(0, 30).map((field) => ({
    key: field?.key,
    label: field?.label || field?.key,
    type: field?.type || "string",
    required: !!field?.required,
  }));
  try {
    return sanitizeFields(fields);
  } catch {
    return [];
  }
}

export function normalizePlan(raw) {
  const title = String(raw?.title || "새 앱").trim().slice(0, 80) || "새 앱";
  const id = String(raw?.id || title)
    .toLowerCase()
    .replace(/[^a-z0-9가-힣-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "plan";
  const collections = [];
  for (const item of (Array.isArray(raw?.collections) ? raw.collections : []).slice(0, 5)) {
    try {
      const name = sanitizeCollectionName(item?.name);
      collections.push({
        name,
        label: String(item?.label || name).slice(0, 80),
        fields: normalizeFields(item?.fields),
      });
    } catch {
      // 깨진 기록 칸은 계획에서 뺀다.
    }
  }
  const capabilities = (Array.isArray(raw?.capabilities) ? raw.capabilities : [])
    .map((item) => String(item))
    .filter((item) => item === "members" || item === "ai" || item === "context");
  const policy = ["submission", "shared", "dashboard"].includes(raw?.policyTemplate)
    ? raw.policyTemplate
    : "submission";
  const screens = (Array.isArray(raw?.screens) ? raw.screens : []).slice(0, 4).map((screen) => ({
    name: String(screen?.name || "화면").trim().slice(0, 40) || "화면",
    summary: String(screen?.summary || "").trim().slice(0, 160),
  })).filter((screen) => screen.name);
  return {
    id,
    title,
    purpose: String(raw?.purpose || "").trim().slice(0, 300),
    audience: String(raw?.audience || "학생").trim().slice(0, 80) || "학생",
    screens: screens.length ? screens : [{ name: "기록", summary: "내용을 남기고 봅니다." }],
    collections,
    capabilities,
    policyTemplate: policy,
    interactions: cleanLines(raw?.interactions, 6, 160),
  };
}

export function renderPlanSpec(plan) {
  const body = normalizePlan(plan);
  const collections = body.collections.map((collection) => {
    const fields = collection.fields.map((field) => `${field.key}:${field.type}${field.required ? ":required" : ""}`).join(", ");
    return `- ${collection.name} (${collection.label}): ${fields}`;
  }).join("\n");
  const screens = body.screens.map((screen) => `- ${screen.name}: ${screen.summary}`).join("\n");
  return [
    `Build one school app from this confirmed plan. Use these collection and field names exactly.`,
    `Title: ${body.title}`,
    `Purpose: ${body.purpose}`,
    `Audience: ${body.audience}`,
    `Policy: ${body.policyTemplate}`,
    `Capabilities: ${body.capabilities.join(", ") || "none"}`,
    `Screens:\n${screens}`,
    `Collections:\n${collections || "- none"}`,
    `Interactions:\n${body.interactions.map((item) => `- ${item}`).join("\n") || "- keep the main task on one page"}`,
  ].join("\n");
}

function planFromApp(kind, variant) {
  const app = CANNED_APPS[kind] || CANNED_APPS.reading;
  const split = variant === "split";
  const shared = variant === "shared";
  return normalizePlan({
    id: `${kind}-${variant}`,
    title: split ? `${app.title} · 화면 나누기` : shared ? `${app.title} · 함께 보기` : app.title,
    purpose: app.description,
    audience: shared ? "학생과 선생님" : "학생",
    screens: split
      ? [
        { name: "적기", summary: "내용을 남깁니다." },
        { name: "목록", summary: "남긴 내용을 봅니다." },
      ]
      : [{ name: "한 화면", summary: app.description }],
    collections: app.dataNeeds,
    capabilities: app.capabilities || [],
    policyTemplate: shared ? "shared" : "submission",
    interactions: split
      ? ["한 화면에서 적고, 다른 화면에서 목록을 봅니다."]
      : shared
        ? ["학생은 자기 기록을 남기고, 선생님은 전체를 봅니다."]
        : ["적으면 아래 목록에 바로 보입니다."],
  });
}

export function proposalsForMessage(message) {
  const kind = pickCannedKind(message);
  return [
    planFromApp(kind, "short"),
    planFromApp(kind, "split"),
    planFromApp(kind, "shared"),
  ];
}

export function mockPlanTurn({ message, history = [] }) {
  const corpus = [message, ...(history || []).map((line) => line?.text)].join("\n");
  const specific = /독서|퀴즈|투표|실험|신청|기록|학생|선생님|책/.test(corpus);
  if (!specific) {
    return {
      reply: "누가 쓰나요? 무엇을 남기나요?",
      questions: ["누가 쓰나요?", "무엇을 남기나요?"],
      proposals: [],
    };
  }
  return {
    reply: "이렇게 만들 수 있어요. 하나를 고르거나, 대화로 고쳐 주세요.",
    questions: [],
    proposals: proposalsForMessage(corpus),
  };
}

export function parsePlanResponse(text) {
  const raw = String(text || "");
  const block = raw.match(/<<<PLAN>>>([\s\S]*?)<<<END>>>/i);
  if (!block && /<!doctype|<html|<<<HTML>>>/i.test(raw)) return null;
  const source = block ? safeJson(block[1]) : null;
  if (!source || typeof source !== "object") return null;
  const proposals = (Array.isArray(source.proposals) ? source.proposals : [])
    .map((item) => normalizePlan(item))
    .filter((item) => item.title)
    .slice(0, 3);
  const questions = cleanLines(source.questions, 2, 120);
  const reply = String(source.reply || "").trim().slice(0, 500);
  if (/<html/i.test(reply)) return null;
  if (!proposals.length && !questions.length && !reply) return null;
  return {
    reply: reply || (proposals.length
      ? "이렇게 만들 수 있어요. 하나를 골라 주세요."
      : questions.join(" ")),
    questions,
    proposals,
  };
}

function publicText(value, max) {
  return String(value || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\bsk-[A-Za-z0-9_-]{8,}\b/g, "[secret]")
    .replace(/\bAKIA[0-9A-Z]{16}\b/g, "[secret]")
    .replace(/mongodb(?:\+srv)?:\/\/\S+/gi, "[secret]")
    .slice(0, max);
}

export function buildPlanRequest({ message, history = [] }) {
  const turns = (history || []).slice(-8).map((line) => (
    `${line?.role === "assistant" ? "Alter" : "Teacher"}: ${publicText(line?.text, 400)}`
  )).join("\n");
  return {
    maxTokens: PLAN_MAX_TOKENS,
    temperature: 0.3,
    system: PLAN_SYSTEM,
    prompt: `Conversation so far:\n${turns || "(none)"}\n\nTeacher:\n${publicText(message, 2000)}\n\nReturn <<<PLAN>>> JSON <<<END>>> only. Do not write HTML.`,
  };
}

export async function runPlanTurn({ academyId, user, academy, message, history = [], model = "" }) {
  const text = String(message || "").trim();
  if (!text) throw fail(400, "어떤 앱인지 적어 주세요.");
  const mocked = isPlanMock() || !academy?.aiApiKey;
  if (mocked && isPlanMock()) {
    return { ...mockPlanTurn({ message: text, history }), mocked: true, tokenUsage: null };
  }
  if (!academy?.aiApiKey) {
    throw fail(400, "AI 연결이 없습니다. 데모를 보려면 서버에 ALT_APP_STUDIO_MOCK=1 을 설정해 주세요.");
  }
  await assertAiUserQuota(academyId, user, academy);
  const request = buildPlanRequest({ message: text, history });
  const provider = resolveProvider(academy.aiProvider);
  const modelName = resolveModel(provider, String(model || "").trim() || academy.aiModel);
  try {
    const generated = await generateText({
      provider,
      apiKey: academy.aiApiKey,
      model: modelName,
      systemInstruction: request.system,
      messages: [{ role: "user", content: request.prompt }],
      temperature: request.temperature,
      maxTokens: request.maxTokens,
    });
    const parsed = parsePlanResponse(generated.text) || mockPlanTurn({ message: text, history });
    await logAIUsage(academyId, {
      user,
      provider,
      model: modelName,
      feature: "app_plan",
      success: true,
      tokenUsage: generated.tokenUsage,
    });
    return { ...parsed, mocked: false, modelName, tokenUsage: generated.tokenUsage || null };
  } catch (error) {
    await logAIUsage(academyId, {
      user,
      provider,
      model: modelName,
      feature: "app_plan",
      success: false,
      errorCode: error.code || "GENERATION_FAILED",
    });
    throw error;
  }
}

export function classifyEdit(message) {
  const text = String(message || "");
  if (STRUCTURAL_RE.test(text)) return "structural";
  if (VISUAL_RE.test(text)) return "visual";
  return "visual";
}

export function proposePlanUpdate(confirmed, message) {
  const base = normalizePlan(confirmed);
  const note = String(message || "").trim().slice(0, 160);
  return [
    normalizePlan({
      ...base,
      id: `${base.id}-note`,
      interactions: [...base.interactions, note].filter(Boolean),
    }),
    normalizePlan({
      ...base,
      id: `${base.id}-screen`,
      screens: [...base.screens, { name: "추가 화면", summary: note || "요청한 내용을 따로 보여 줍니다." }],
      interactions: [...base.interactions, "새 화면을 하나 더합니다."],
    }),
  ];
}

export function beginStudioTurn({ mode, html, plan, message }) {
  const hasApp = mode === "edit" && !isPlaceholderHtml(html);
  const confirmed = plan?.status === "confirmed" && plan?.confirmed?.title;
  if (hasApp && confirmed && classifyEdit(message) === "structural") {
    return {
      needsPlanConfirm: true,
      reply: "화면이나 기록 칸이 바뀝니다. 고친 계획을 확인한 뒤에 반영합니다.",
      proposals: proposePlanUpdate(plan.confirmed, message),
    };
  }
  if (!hasApp && !confirmed) {
    throw fail(400, "계획을 정한 뒤에 화면을 만듭니다.", "PLAN_REQUIRED");
  }
  return { needsPlanConfirm: false, reply: "", proposals: [] };
}

export function confirmPlanState(current, rawPlan) {
  const confirmed = normalizePlan(rawPlan);
  const revision = Number(current?.revision || 0) + 1;
  const versions = [...(Array.isArray(current?.versions) ? current.versions : []), {
    revision,
    at: new Date().toISOString(),
    plan: confirmed,
  }].slice(-20);
  return {
    status: "confirmed",
    revision,
    confirmed,
    proposals: [],
    versions,
  };
}

export function derivePlanFromApp({ title, description, collections, capabilities, policyTemplate }) {
  const plan = normalizePlan({
    id: "derived",
    title: title || "이 앱",
    purpose: description || "지금 화면에서 읽은 계획입니다.",
    audience: "이 앱을 쓰는 사람",
    screens: [{ name: "지금 화면", summary: "이미 만들어 둔 화면을 유지합니다." }],
    collections: collections || [],
    capabilities: capabilities || [],
    policyTemplate: policyTemplate || "submission",
    interactions: ["지금 기록 칸과 화면을 기준으로 합니다."],
  });
  return {
    reply: "지금 앱에서 계획을 읽어 왔습니다. 저장해도 화면은 다시 만들지 않습니다.",
    questions: [],
    proposals: [plan],
  };
}

export function presentPlan(plan) {
  const confirmed = plan?.confirmed?.title ? plan.confirmed : null;
  return {
    status: plan?.status || "none",
    revision: Number(plan?.revision || 0),
    confirmed,
    proposals: Array.isArray(plan?.proposals) ? plan.proposals : [],
    versions: (Array.isArray(plan?.versions) ? plan.versions : []).map((item) => ({
      revision: item.revision,
      at: item.at,
      title: item.plan?.title || "",
    })),
  };
}
