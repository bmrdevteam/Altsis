/**
 * deck-draft: 요청과 자료로 발표를 쓴다.
 * 글을 한 번에 쓰고(짜임), 「자유」면 쪽마다 디자인을 받는다. 걸린 쪽은 한 번 다시 받고, 그래도 걸리면 짜임으로 둔다.
 * 쪽은 화면이 만든다(frontend/deck/src/draft). 서버는 파일을 만들지 않는다.
 */
import { AI_ERRORS, repairAndParseJson, truncateText } from "../../../aiPromptPolicy.js";
import { resolveModel, resolveProvider } from "../../../aiProvider.js";
import { logAIUsage } from "../../../aiUsage.js";
import { buildMultimodalUserContent, namesTopic, say, topicAsk, topicAskRule } from "../../../aiAlterPublic.js";
import { picturesEnabled } from "../../../pictures/pixabay.js";
import { pickPictures } from "../../../pictures/pick.js";
import {
  assertVisionIfNeeded, hasImageAttachments, IMAGE_HINT, mapProviderError, mergeContextSourceText, mergeTokenUsage,
  resolveDeckGuidelines, runEvaluationGeneration, SKILL_IDS,
} from "../../kernel/index.js";
import { registerDraftSkill } from "../../registry.js";
import { DECK_MODES, readDeck, strangeNumbers } from "./contract.js";
import { checkDesign } from "./pageDesign.js";
import { DECK_SYSTEM, designPrompt, writePrompt } from "./prompts.js";

const PROFILE = { feature: "deck_draft", temperature: 0.45, maxTokens: 8192 };
/** 주제가 아니라 만들 것의 종류를 말하는 낱말 */
const KIND_WORDS = "발표 자료 슬라이드 피피티 프레젠테이션 PPT ppt 하나 한개 간단 짧은 짧게 멋진 멋지게 예쁜 예쁘게 새로 수업";
const LIMITS = { source: 12000, request: 2000, mood: 120, after: 2000 };
/** 쪽 디자인을 한꺼번에 맡기는 수. 늘리면 빨라지지만 공급자의 분당 한도에 닿는다. */
const TOGETHER = 2;
/** 짜임 가운데 그림 자리가 있는 것(화면의 deck/src/draft/layouts.ts) */
const PICTURED = new Set(["cover", "ask", "list", "big", "end"]);

const fail = (message, code, status) => Object.assign(new Error(message), { code, status });

/** 낱말에 든 사람 이름을 가려내는 데 쓴다. 읽지 못하면 그림을 찾지 않는다. */
const schoolNames = async (academyId) => {
  const { User } = await import("../../../../models/index.js");
  const users = await User(academyId).find({}).select("userName").limit(20000).lean();
  return new Set(users.map(({ userName }) => String(userName || "").trim()).filter(Boolean));
};

const inTurns = async (values, size, work) => {
  const results = Array(values.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(size, values.length) }, async () => {
    while (next < values.length) {
      const at = next++;
      results[at] = await work(values[at], at);
    }
  }));
  return results;
};

export const executeDeckDraftSkill = async ({ academyId, user, academy, season, school, context = {}, message = "", onEvent }, deps = {}) => {
  const emit = typeof onEvent === "function" ? onEvent : () => {};
  const mode = DECK_MODES.includes(context.deckMode) ? context.deckMode : "layout";
  const free = mode === "free";
  const handoff = !!context.aiTaskHandoff;
  const request = truncateText(String(message || "").trim(), LIMITS.request);
  const source = mergeContextSourceText(context, "", LIMITS.source);
  const mood = truncateText(String(context.deckMood || "").trim(), LIMITS.mood);
  const after = truncateText(String(context.currentContent || "").trim(), LIMITS.after);
  const attachments = Array.isArray(context.attachments) ? context.attachments : [];
  if (!request && !source && !hasImageAttachments(context)) {
    throw fail("무엇에 관한 발표인지 적거나 자료를 붙여 주세요.", AI_ERRORS.NEEDS_INPUT, 400);
  }

  const provider = resolveProvider(academy.aiProvider);
  const modelName = resolveModel(provider, academy.aiModel);
  assertVisionIfNeeded(modelName, context);
  const withPictures = context.deckPictures !== false && (deps.picturesEnabled || picturesEnabled)();
  const guide = await resolveDeckGuidelines(academyId, school, season, context);

  let tokenUsage = null;
  const generate = async (content, progressLabel) => {
    const generated = await runEvaluationGeneration({
      provider, apiKey: academy.aiApiKey, modelName, profile: PROFILE, systemInstruction: DECK_SYSTEM,
      messages: [{ role: "user", content }], onEvent: emit, progressLabel,
    });
    tokenUsage = mergeTokenUsage(tokenUsage, generated.tokenUsage);
    return generated.text || "";
  };
  const record = (success, errorCode) =>
    logAIUsage(academyId, { user, provider, model: modelName, feature: PROFILE.feature, success, errorCode, tokenUsage });

  /** 쪽 하나의 디자인. 두 번 받아도 걸리면 null */
  const design = async (page, at, { deck, picture, label }) => {
    let problems;
    let previous;
    for (let turn = 0; turn < 2; turn += 1) {
      const prompt = designPrompt({ page, at, total: deck.pages.length, look: deck.look, style: deck.style, mood, picture, problems, previous });
      previous = repairAndParseJson(await generate(prompt, label));
      const checked = checkDesign(previous, page, deck.look);
      if (!checked.problems.length) return checked.spec;
      problems = checked.problems;
    }
    return null;
  };

  const designAll = async (deck, pictures) => {
    if (handoff) return deck.pages.map((page) => {
      const checked = checkDesign(page.design, page, deck.look);
      return checked.problems.length ? null : checked.spec;
    });
    let done = 0;
    const tell = () => emit("step", { message: say("think.deckDesign", { done, total: deck.pages.length }).text });
    tell();
    return inTurns(deck.pages, TOGETHER, async (page, at) => {
      // 한 쪽을 그리지 못해도 글은 이미 있으므로 그 쪽만 짜임으로 둔다.
      const spec = await design(page, at, { deck, picture: pictures[at], label: say("think.label.deckDesign", { page: at + 1, total: deck.pages.length }).text }).catch(() => null);
      done += 1;
      tell();
      return spec;
    });
  };

  const findPictures = async (pages) => {
    const wanted = pages.map((page) => (withPictures && page.find && (free || PICTURED.has(page.layout)) ? page : {}));
    if (!wanted.some(({ find }) => find)) return pages.map(() => null);
    emit("step", { message: say("think.deckPictures").text });
    const names = await (deps.schoolNames || schoolNames)(academyId).catch(() => null);
    return names ? (deps.pickPictures || pickPictures)(wanted, { orientation: free ? "horizontal" : "vertical", names }) : pages.map(() => null);
  };

  try {
    const askTurn = { what: "발표", hasTopic: namesTopic(request, KIND_WORDS), places: mood ? ["느낌"] : [], writeMode: "create", sourceText: source, attachments };
    const prompt = `${writePrompt({ request, source, guide, mood, withPictures, free, together: free && handoff, after })}
${hasImageAttachments(context) ? `\n${IMAGE_HINT}\n` : ""}${topicAskRule(context, askTurn)}`;
    emit("step", { message: "AI가 발표를 쓰고 있습니다..." });
    const written = await generate(await buildMultimodalUserContent(prompt, attachments), say("think.label.deckWrite").text);
    const asked = topicAsk(context, askTurn, { text: written, skill: SKILL_IDS.DECK_DRAFT, provider, modelName, tokenUsage });
    if (asked) return asked;
    const deck = readDeck(repairAndParseJson(written));
    if (!deck) throw fail("발표를 만들지 못했습니다. 다시 시도해 주세요.", AI_ERRORS.EMPTY_RESPONSE, 502);

    const pictures = await findPictures(deck.pages);
    deck.pages = deck.pages.map(({ find, ...page }, at) => ({ ...page, ...(pictures[at] && { picture: pictures[at].id, find }) }));
    const specs = free ? await designAll(deck, pictures) : [];
    const pages = deck.pages.map(({ design: _design, ...page }, at) => ({ ...page, ...(specs[at] && { spec: specs[at] }) }));
    record(true);
    return {
      skill: SKILL_IDS.DECK_DRAFT, provider, modelName, tokenUsage,
      text: `「${deck.title}」 발표 ${pages.length}쪽을 만들었습니다.`,
      draft: {
        kind: "deck", mode, title: deck.title, look: deck.look, pages,
        checks: deck.checks,
        // 자료가 있을 때만 자료에 없는 수를 짚는다. 사진 안의 수는 읽을 수 없어 짚지 않는다.
        numbers: source && !hasImageAttachments(context) ? strangeNumbers(pages, `${request}\n${source}\n${after}`) : [],
        pictures: pictures.filter(Boolean).map(({ id, user: by, page }) => ({ id, by, page })),
      },
    };
  } catch (err) {
    if (!err.code) err.code = mapProviderError(err);
    record(false, err.code);
    throw err;
  }
};

registerDraftSkill(SKILL_IDS.DECK_DRAFT, { execute: executeDeckDraftSkill, modelTier: "upper" });
