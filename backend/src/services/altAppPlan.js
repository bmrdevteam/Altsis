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
export const PLAN_QUESTION_CAP = 6;

const PLAN_SYSTEM = `You are Alter, a product designer planning one school app before any screen is built.
Do not write HTML, CSS, or JavaScript.
Ask exactly one short question about the single most important unknown among purpose, audience, records, screens, permissions, and capabilities.
Skip anything already present in the understanding JSON or obvious from it.
Write message, question, and options in Korean. Keep JSON keys in English.
Put one short reflection of what you understood in message, then the question.
Add options only when the question has a few natural answers: 2 to 5 short strings. Set multi true only when several answers can be true together. Omit options for an open question.
When the teacher asks to build, or askedCount is ${PLAN_QUESTION_CAP} or more, or nothing important is unknown, set readyToBuild true, fill reasonable defaults, and include one proposal. Then question is "이대로 만들까요?" and options are ["이대로 만들기", "더 이야기하기"].
Return only this envelope:
<<<PLAN>>>
{"message":"","question":"","options":[],"multi":false,"understanding":{"title":"","purpose":"","audience":"","records":"","fields":[],"screens":"","permissions":"","capabilities":[]},"readyToBuild":false,"proposal":null}
<<<END>>>
proposal, when present, uses collection names in lowercase snake_case and field types string, number, boolean, date, file, or relation.
capabilities may include only "context", "members", and "ai".
policyTemplate is submission, shared, or dashboard.`;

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

export function emptyUnderstanding() {
  return {
    title: "",
    purpose: "",
    audience: "",
    records: "",
    fields: [],
    screens: "",
    permissions: "",
    capabilities: [],
    focus: "",
  };
}

export function normalizeUnderstanding(raw) {
  const source = raw && typeof raw === "object" ? raw : {};
  const capabilities = (Array.isArray(source.capabilities) ? source.capabilities : [])
    .map((item) => String(item))
    .filter((item) => item === "members" || item === "ai" || item === "context");
  return {
    title: String(source.title || "").trim().slice(0, 80),
    purpose: String(source.purpose || "").trim().slice(0, 200),
    audience: String(source.audience || "").trim().slice(0, 80),
    records: String(source.records || "").trim().slice(0, 200),
    fields: cleanLines(source.fields, 8, 40),
    screens: String(source.screens || "").trim().slice(0, 80),
    permissions: String(source.permissions || "").trim().slice(0, 80),
    capabilities,
    focus: String(source.focus || "").trim().slice(0, 40),
  };
}

function policyFor(permissions) {
  if (/반 전체|함께/.test(permissions)) return "shared";
  if (/선생님/.test(permissions)) return "dashboard";
  return "submission";
}

export function planFromUnderstanding(raw) {
  const understanding = normalizeUnderstanding(raw);
  const corpus = [understanding.purpose, understanding.records, understanding.title].join(" ");
  const app = CANNED_APPS[pickCannedKind(corpus)] || CANNED_APPS.reading;
  const screens = understanding.screens === "적기와 목록"
    ? [
      { name: "적기", summary: "내용을 남깁니다." },
      { name: "목록", summary: "남긴 내용을 봅니다." },
    ]
    : [{ name: "한 화면", summary: understanding.purpose || app.description }];
  return normalizePlan({
    id: "interview",
    title: understanding.title || app.title,
    purpose: understanding.purpose || app.description,
    audience: understanding.audience || "학생",
    screens,
    collections: app.dataNeeds,
    capabilities: understanding.capabilities.length ? understanding.capabilities : (app.capabilities || []),
    policyTemplate: policyFor(understanding.permissions),
    interactions: [understanding.records || "적으면 아래 목록에 바로 보입니다."],
  });
}

function cloneUnderstanding(raw) {
  const understanding = normalizeUnderstanding(raw);
  return { ...understanding, fields: [...understanding.fields], capabilities: [...understanding.capabilities] };
}

function inferUnderstanding(base, text) {
  const next = cloneUnderstanding(base);
  if (!next.purpose) {
    if (/독서|책/.test(text)) next.purpose = "읽은 책을 남깁니다.";
    else if (/퀴즈|문제/.test(text)) next.purpose = "수업 내용을 문제로 확인합니다.";
    else if (/투표/.test(text)) next.purpose = "하나를 골라 투표합니다.";
    else if (/실험/.test(text)) next.purpose = "실험과 결과를 남깁니다.";
  }
  if (!next.audience) {
    if (/학생과 선생|선생님과 학생/.test(text)) next.audience = "학생과 선생님";
    else if (/선생님|교사/.test(text) && !/학생/.test(text)) next.audience = "선생님";
    else if (/학생/.test(text)) next.audience = "학생";
  }
  if (/자기만|자기 기록/.test(text)) next.permissions = "자기만";
  if (/선생님도/.test(text)) next.permissions = "선생님도";
  if (/반 전체/.test(text)) next.permissions = "반 전체";
  if (/한 화면/.test(text)) next.screens = "한 화면";
  if (/적기와 목록/.test(text)) next.screens = "적기와 목록";
  if (/객관식|단답|둘 다/.test(text) && /퀴즈|문제/.test(next.purpose)) next.records = text;
  const picked = ["제목", "쓴 사람", "느낀 점", "읽은 날짜", "실험 이름", "관찰", "결과"]
    .filter((item) => text.includes(item));
  if (picked.length) {
    next.records = picked.join(", ");
    next.fields = picked;
  }
  return next;
}

function applyAnswer(understanding, message) {
  const text = String(message || "").trim();
  if (!text || /^(시작|시작해 주세요|더 이야기하기|이대로 만들기)$/.test(text) || /이제 만들|만들어 줘|만들어줘/.test(text)) {
    return cloneUnderstanding(understanding);
  }
  const next = inferUnderstanding(understanding, text);
  if (next.focus === "purpose" && !next.purpose) next.purpose = text.slice(0, 160);
  if (next.focus === "audience" && !next.audience) next.audience = text.slice(0, 80);
  if (next.focus === "records" && !next.records) next.records = text.slice(0, 160);
  if (next.focus === "permissions" && !next.permissions) next.permissions = text.slice(0, 80);
  if (next.focus === "screens" && !next.screens) next.screens = text.slice(0, 80);
  if (next.focus === "revise" && !inferUnderstanding(understanding, text).records) next.records = text.slice(0, 160);
  return next;
}

function missingSlot(understanding) {
  if (!understanding.purpose) return "purpose";
  if (!understanding.audience) return "audience";
  if (!understanding.records) return "records";
  if (!understanding.permissions) return "permissions";
  if (!understanding.screens) return "screens";
  return "";
}

function questionFor(slot, understanding) {
  if (slot === "revise") return { question: "무엇을 바꾸고 싶나요?", options: undefined, multi: false };
  if (slot === "audience") {
    return { question: "누가 주로 쓰나요?", options: ["학생", "선생님", "학생과 선생님"], multi: false };
  }
  if (slot === "records") {
    if (/독서|책/.test(understanding.purpose)) {
      return { question: "책에 대해 무엇을 남길까요?", options: ["제목", "쓴 사람", "느낀 점", "읽은 날짜"], multi: true };
    }
    if (/퀴즈|문제/.test(understanding.purpose)) {
      return { question: "문제는 어떤 형태인가요?", options: ["객관식", "단답", "둘 다"], multi: false };
    }
    if (/실험/.test(understanding.purpose)) {
      return { question: "실험에서 무엇을 남길까요?", options: ["실험 이름", "관찰", "결과"], multi: true };
    }
    if (/투표/.test(understanding.purpose)) return { question: "무엇에 투표하나요?", options: undefined, multi: false };
    return { question: "무엇을 기록하나요?", options: undefined, multi: false };
  }
  if (slot === "permissions") {
    return { question: "기록은 누가 보나요?", options: ["자기만", "선생님도", "반 전체"], multi: false };
  }
  if (slot === "screens") {
    return { question: "화면은 어떻게 나눌까요?", options: ["한 화면", "적기와 목록"], multi: false };
  }
  return { question: "어떤 일을 돕는 앱인가요?", options: undefined, multi: false };
}

function hasBatchim(text) {
  const last = Array.from(String(text || "")).pop() || "";
  const code = last.charCodeAt(0);
  if (code < 0xac00 || code > 0xd7a3) return true;
  return (code - 0xac00) % 28 !== 0;
}

function reflection(before, after) {
  if (after.records && after.records !== before.records) {
    return `${after.records}${hasBatchim(after.records) ? "을" : "를"} 남기면 되겠네요.`;
  }
  if (after.audience && after.audience !== before.audience) {
    return `${after.audience}${hasBatchim(after.audience) ? "이" : "가"} 쓰는 앱이군요.`;
  }
  if (after.permissions && after.permissions !== before.permissions) return `${after.permissions} 보는 걸로 둘게요.`;
  if (after.purpose && after.purpose !== before.purpose) return after.purpose;
  return "";
}

function fillDefaults(raw) {
  const next = cloneUnderstanding(raw);
  if (!next.purpose) next.purpose = "기록을 남깁니다.";
  if (!next.audience) next.audience = "학생";
  if (!next.records) {
    if (/독서|책/.test(next.purpose)) next.records = "제목, 쓴 사람, 느낀 점";
    else if (/퀴즈|문제/.test(next.purpose)) next.records = "객관식";
    else if (/실험/.test(next.purpose)) next.records = "실험 이름, 관찰, 결과";
    else if (/투표/.test(next.purpose)) next.records = "선택지";
    else next.records = "제목과 내용";
  }
  if (!next.permissions) next.permissions = "자기만";
  if (!next.screens) next.screens = "한 화면";
  next.focus = "";
  return next;
}

function readyTurn(understanding, askedCount) {
  const filled = fillDefaults(understanding);
  const proposal = planFromUnderstanding(filled);
  const message = `${proposal.title}으로 만들게요. ${filled.audience}${hasBatchim(filled.audience) ? "이" : "가"} ${filled.records}${hasBatchim(filled.records) ? "을" : "를"} 남기고, ${filled.permissions} 봅니다. 이대로 만들까요?`;
  return {
    message,
    question: "이대로 만들까요?",
    options: ["이대로 만들기", "더 이야기하기"],
    multi: false,
    understanding: filled,
    readyToBuild: true,
    proposal,
    askedCount,
    reply: message,
  };
}

function askTurn(understanding, slot, askedCount, before) {
  const asked = questionFor(slot, understanding);
  const next = cloneUnderstanding(understanding);
  next.focus = slot;
  const lead = reflection(before, understanding);
  const message = [lead, asked.question].filter(Boolean).join(" ");
  return {
    message,
    question: asked.question,
    ...(asked.options ? { options: asked.options } : {}),
    multi: !!asked.multi,
    understanding: next,
    readyToBuild: false,
    askedCount,
    reply: message,
  };
}

export function mockPlanTurn({ message = "", understanding = null, askedCount = 0 } = {}) {
  const text = String(message || "").trim();
  const before = cloneUnderstanding(understanding);
  const count = Number(askedCount) || 0;
  const start = !text || /^(시작|시작해 주세요)$/.test(text);
  const moreTalk = /더 이야기/.test(text);
  const buildNow = /이제 만들|이대로 만들|만들어 줘|만들어줘/.test(text);
  const next = start ? before : applyAnswer(before, text);
  if (buildNow || (!moreTalk && !start && count >= PLAN_QUESTION_CAP)) return readyTurn(next, count);
  const slot = missingSlot(next);
  if (!slot && !moreTalk && !start) return readyTurn(next, count);
  if (!slot && moreTalk) {
    return askTurn(next, "revise", count + 1, before);
  }
  if (slot === "revise" || (!slot && start)) {
    return askTurn(next, "purpose", count + 1, before);
  }
  return askTurn(next, slot || "purpose", count + 1, before);
}

export function normalizeInterviewTurn(raw) {
  if (!raw || typeof raw !== "object") return null;
  const message = String(raw.message || raw.reply || "").trim().slice(0, 500);
  if (!message || /<html|<!doctype/i.test(message)) return null;
  const readyToBuild = !!raw.readyToBuild;
  let options;
  if (readyToBuild) {
    options = ["이대로 만들기", "더 이야기하기"];
  } else if (raw.options != null) {
    if (!Array.isArray(raw.options)) return null;
    const cleaned = raw.options.map((item) => String(item || "").trim()).filter(Boolean);
    if (cleaned.length && (cleaned.length < 2 || cleaned.length > 5)) return null;
    if (cleaned.length) options = cleaned;
  }
  const understanding = normalizeUnderstanding(raw.understanding);
  const proposal = readyToBuild ? normalizePlan(raw.proposal || planFromUnderstanding(understanding)) : null;
  const question = String(raw.question || "").trim().slice(0, 160);
  return {
    message,
    question: readyToBuild ? "이대로 만들까요?" : (question || null),
    ...(options ? { options } : {}),
    multi: !readyToBuild && !!raw.multi && !!options,
    understanding,
    readyToBuild,
    ...(proposal ? { proposal } : {}),
  };
}

export function parsePlanResponse(text) {
  const raw = String(text || "");
  const block = raw.match(/<<<PLAN>>>([\s\S]*?)<<<END>>>/i);
  if (!block && /<!doctype|<html|<<<HTML>>>/i.test(raw)) return null;
  const source = block ? safeJson(block[1]) : safeJson(raw);
  return normalizeInterviewTurn(source);
}

function publicText(value, max) {
  return String(value || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\bsk-[A-Za-z0-9_-]{8,}\b/g, "[secret]")
    .replace(/\bAKIA[0-9A-Z]{16}\b/g, "[secret]")
    .replace(/mongodb(?:\+srv)?:\/\/\S+/gi, "[secret]")
    .slice(0, max);
}

export function buildPlanRequest({ message, understanding = null, askedCount = 0 }) {
  return {
    maxTokens: PLAN_MAX_TOKENS,
    temperature: 0.3,
    system: PLAN_SYSTEM,
    prompt: `Understanding so far:\n${publicText(JSON.stringify(normalizeUnderstanding(understanding)), 2000)}\nQuestions already asked: ${Number(askedCount) || 0}\nTeacher's latest answer:\n${publicText(message, 500)}\n\nReturn <<<PLAN>>> JSON <<<END>>> only. Do not write HTML. Do not repeat earlier questions.`,
  };
}

export async function runPlanTurn({
  academyId,
  user,
  academy,
  message,
  understanding = null,
  askedCount = 0,
  model = "",
}) {
  const text = String(message || "").trim() || "시작";
  const mocked = isPlanMock() || !academy?.aiApiKey;
  if (mocked && isPlanMock()) {
    return {
      ...mockPlanTurn({ message: text, understanding, askedCount }),
      mocked: true,
      tokenUsage: null,
    };
  }
  if (!academy?.aiApiKey) {
    throw fail(400, "AI 연결이 없습니다. 데모를 보려면 서버에 ALT_APP_STUDIO_MOCK=1 을 설정해 주세요.");
  }
  await assertAiUserQuota(academyId, user, academy);
  const request = buildPlanRequest({ message: text, understanding, askedCount });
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
    const parsed = parsePlanResponse(generated.text) || mockPlanTurn({ message: text, understanding, askedCount });
    if (parsed.askedCount == null) parsed.askedCount = parsed.readyToBuild ? Number(askedCount) || 0 : (Number(askedCount) || 0) + 1;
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
  const understanding = plan?.understanding ? normalizeUnderstanding(plan.understanding) : null;
  const interview = plan?.interview?.message ? {
    message: String(plan.interview.message).slice(0, 500),
    question: plan.interview.question || null,
    options: Array.isArray(plan.interview.options) ? plan.interview.options.slice(0, 5) : [],
    multi: !!plan.interview.multi,
    readyToBuild: !!plan.interview.readyToBuild,
  } : null;
  return {
    status: plan?.status || "none",
    revision: Number(plan?.revision || 0),
    confirmed,
    proposals: Array.isArray(plan?.proposals) ? plan.proposals : [],
    understanding,
    askedCount: Number(plan?.askedCount || 0),
    interview,
    versions: (Array.isArray(plan?.versions) ? plan.versions : []).map((item) => ({
      revision: item.revision,
      at: item.at,
      title: item.plan?.title || "",
    })),
  };
}
