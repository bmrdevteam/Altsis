/**
 * deck-draft: 요청과 자료로 발표를 쓴다. 열린 발표에 이미 쪽이 있으면 그 발표를 고친다(할 일만 적고, 나머지는 그대로 남는다).
 * 글을 한 번에 쓰고(짜임), 「자유」면 쪽마다 디자인을 받는다. 걸린 쪽은 한 번 다시 받고, 그래도 걸리면 짜임으로 둔다.
 * 쪽은 화면이 만든다(frontend/deck/src/draft). 서버는 파일을 만들지 않는다.
 */
import { AI_ERRORS, repairAndParseJson, truncateText } from "../../../aiPromptPolicy.js";
import { resolveModel, resolveProvider } from "../../../aiProvider.js";
import { logAIUsage } from "../../../aiUsage.js";
import { buildMultimodalUserContent, namesTopic, pagesMiss, say, topicAsk, topicAskRule } from "../../../aiAlterPublic.js";
import { picturesEnabled } from "../../../pictures/pixabay.js";
import { pickPictures } from "../../../pictures/pick.js";
import {
  assertVisionIfNeeded, DOC_LOOKS, findLook, hasImageAttachments, IMAGE_HINT, mapProviderError, mergeContextSourceText, mergeTokenUsage,
  resolveDeckGuidelines, runEvaluationGeneration, SKILL_IDS,
} from "../../kernel/index.js";
import { plainChecks } from "../../kernel/checkSection.js";
import { registerDraftSkill } from "../../registry.js";
import { DECK_MODES, DECK_NAMES, newTexts, readDeck, strangeNumbers } from "./contract.js";
import { editTexts, readEdits } from "./edits.js";
import { checkDesign } from "./pageDesign.js";
import { DECK_SYSTEM, designPrompt, editPrompt, repairPrompt, writePrompt } from "./prompts.js";
import { isRevision, priorWords, readPrior, readRevision, revisedText, reviseText } from "./revise.js";
import { deckViewText, readDeckView, viewWords } from "./view.js";

const PROFILE = { feature: "deck_draft", temperature: 0.45, maxTokens: 8192 };
/** 주제가 아니라 만들 것의 종류를 말하는 낱말 */
const KIND_WORDS = "발표 자료 슬라이드 피피티 프레젠테이션 PPT ppt 하나 한개 간단 짧은 짧게 멋진 멋지게 예쁜 예쁘게 새로 수업";
const LIMITS = { source: 12000, request: 2000, mood: 120 };
/** 쪽 디자인을 한꺼번에 맡기는 수. 늘리면 빨라지지만 공급자의 분당 한도에 닿는다. */
const TOGETHER = 2;
/** 짜임 가운데 그림 자리가 있는 것(화면의 deck/src/draft/layouts.ts) */
const PICTURED = new Set(["cover", "ask", "list", "big", "end"]);
/** 견본 스타일로 그릴 때(화면의 samples/deckDraft.ts). 표지와 끝에는 스타일의 그림이 있다. */
const PICTURED_STYLED = new Set(["ask", "list", "big"]);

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
  // 이 대화에서 만든 초안을 고치는 턴(revise.js). 열린 발표가 있으면 그것을 고친다.
  const prior = context.deckView || context.aiTaskHandoff ? null : readPrior(context.priorDeck);
  const asMode = context.deckMode ?? prior?.mode;
  const mode = DECK_MODES.includes(asMode) ? asMode : "layout";
  const free = mode === "free";
  const handoff = !!context.aiTaskHandoff;
  const request = truncateText(String(message || "").trim(), LIMITS.request);
  const source = mergeContextSourceText(context, "", LIMITS.source);
  const mood = truncateText(String(context.deckMood || "").trim(), LIMITS.mood);
  const view = readDeckView(context.deckView);
  let seen = view && deckViewText(view, request, { whole: handoff });
  // 견본 스타일로 그리는가. 우리 스타일이 아닌 발표를 고칠 때는 선생님이 고른 때만 입힌다. 「자유」는 AI가 쪽을 그린다.
  const picked = findLook(DOC_LOOKS, context.deckLook);
  const styled = !free && typeof context.deckLook === "string" && context.deckLook !== "plain" && (!view || view.wears || picked) ? { picked } : null;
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
      if (page.spec) return page.spec; // 고치지 않은 앞 초안의 쪽
      // 한 쪽을 그리지 못해도 글은 이미 있으므로 그 쪽만 짜임으로 둔다.
      const spec = await design(page, at, { deck, picture: pictures[at], label: say("think.label.deckDesign", { page: at + 1, total: deck.pages.length }).text }).catch(() => null);
      done += 1;
      tell();
      return spec;
    });
  };

  /** 새 쪽들과 그림을 바꾸는 일(changes)의 그림. 다시 쓰는 그림(kept)은 찾지 않는다. */
  const findPictures = async (pages, changes) => {
    const wanted = [
      ...pages.map((page) => (withPictures && page.find && !page.kept && (free || (styled ? PICTURED_STYLED : PICTURED).has(page.layout)) ? { find: page.find } : {})),
      ...changes.map(({ find, box }) => (withPictures ? { find, orientation: box && box[2] < box[3] ? "vertical" : "horizontal" } : {})),
    ];
    const own = wanted.map((_, at) => pages[at]?.kept ?? null);
    if (!wanted.some(({ find }) => find)) return own;
    emit("step", { message: say("think.deckPictures").text });
    const names = await (deps.schoolNames || schoolNames)(academyId).catch(() => null);
    const found = names ? await (deps.pickPictures || pickPictures)(wanted, { orientation: free ? "horizontal" : "vertical", names }) : [];
    return own.map((kept, at) => kept ?? found[at] ?? null);
  };

  /**
   * 답을 읽는다. 자세히 보지 못한 쪽이 필요하다면 그 쪽을 자세히 붙여 처음부터 다시 받는다.
   * 걸린 것이 있으면 까닭을 붙여 한 번 다시 받고, 그래도 걸린 것은 빼고 알린다.
   */
  const readAnswer = async (written, promptFor) => {
    const askAgain = async (content) => repairAndParseJson(await generate(await buildMultimodalUserContent(content, attachments), say("think.label.deckEdit").text));
    if (!view) {
      const readNew = (raw) => (prior && isRevision(raw) ? readRevision(raw, prior) : readDeck(raw));
      const answer = repairAndParseJson(written);
      const deck = readNew(answer);
      // 모델은 쪽 수를 세지 못한다: 고칠 쪽만 받아도 여덟 장이 아홉 쪽이 됐다. 세어서 다르면 한 번 다시 받고, 맞을 때만 바꾼다.
      const miss = deck && !handoff ? pagesMiss(request, deck.pages.length) : "";
      if (!miss) return deck;
      emit("step", { message: say("think.deckRepair").text });
      const again = await askAgain(repairPrompt(promptFor(seen), answer, [miss])).then(readNew).catch(() => null);
      return again && !pagesMiss(request, again.pages.length) ? again : deck;
    }
    const read = (raw) => readEdits(raw, view, seen);
    let answer = repairAndParseJson(written);
    let first = read(answer);
    if (first.needs.size && !handoff) {
      emit("step", { message: say("think.deckRead").text });
      seen = deckViewText(view, request, { also: first.needs });
      answer = await askAgain(promptFor(seen));
      first = read(answer);
    }
    if (!first.problems.length || handoff) return first;
    emit("step", { message: say("think.deckRepair").text });
    const again = read(await askAgain(repairPrompt(promptFor(seen), answer, first.problems)));
    return again.ops.length && again.problems.length <= first.problems.length ? again : first;
  };

  try {
    const askTurn = { what: "발표", hasTopic: namesTopic(request, KIND_WORDS), places: mood ? ["느낌"] : [], writeMode: view || prior ? "refine" : "create", sourceText: source, attachments };
    const turn = { request, source, guide, mood, withPictures, free, together: free && handoff, styled };
    const promptFor = (shown) => `${view ? editPrompt({ ...turn, view: shown.text, partial: shown.brief.size + shown.unread.size > 0, look: view.look, wears: view.wears }) : writePrompt(turn)}${prior ? reviseText(prior) : ""}
${hasImageAttachments(context) ? `\n${IMAGE_HINT}\n` : ""}${topicAskRule(context, askTurn)}`;
    emit("step", { message: view || prior ? "AI가 발표를 고치고 있습니다..." : "AI가 발표를 쓰고 있습니다..." });
    const written = await generate(await buildMultimodalUserContent(promptFor(seen), attachments), say(view || prior ? "think.label.deckEdit" : "think.label.deckWrite").text);
    const base = { skill: SKILL_IDS.DECK_DRAFT, provider, modelName };
    const asked = topicAsk(context, askTurn, { text: written, ...base, tokenUsage });
    if (asked) return asked;
    const deck = await readAnswer(written, promptFor);
    const asks = styled && (picked ?? findLook(DOC_LOOKS, deck?.dress));
    /** 화면이 입힐 스타일. 열린 발표에서는 갈아입힐 때와 새 쪽이 있을 때만 */
    const dress = styled && (view ? (asks ?? view.wears).id : (asks ?? DOC_LOOKS[0]).id);
    const redress = !!view?.wears && !!dress && dress !== view.wears.id;
    if (view && !deck.ops.length && !redress && deck.say) {
      record(true);
      return { ...base, tokenUsage, text: deck.say, draft: null };
    }
    if (!deck || (view && !deck.ops.length && !redress)) {
      throw fail(view || prior ? "발표를 고치지 못했습니다. 다시 시도해 주세요." : "발표를 만들지 못했습니다. 다시 시도해 주세요.", AI_ERRORS.EMPTY_RESPONSE, 502);
    }

    const changes = (deck.ops || []).filter(({ op }) => op === "picture");
    const pictures = await findPictures(deck.pages, changes);
    deck.pages = deck.pages.map(({ find, kept: _kept, ...page }, at) => ({ ...page, ...(pictures[at] && { picture: pictures[at].id, ...(find && { find }) }) }));
    const specs = free && deck.pages.length ? await designAll(deck, pictures) : [];
    const pages = deck.pages.map(({ design: _design, ...page }, at) => ({ ...page, ...(specs[at] && { spec: specs[at] }) }));
    const found = new Map(changes.map((change, at) => [change, pictures[deck.pages.length + at]]));
    const missed = changes.filter((change) => !found.get(change)).map(({ find }) => `「${find}」 그림을 찾지 못했습니다.`);
    const ops = view && deck.ops.flatMap(({ find: _find, ...op }, at) => {
      const change = deck.ops[at];
      return found.has(change) ? (found.get(change) ? [{ ...op, picture: found.get(change).id }] : []) : [op];
    });
    if (view && !ops.length && !redress) {
      record(true);
      return { ...base, tokenUsage, text: missed.join("\n"), draft: null };
    }
    record(true);
    return {
      ...base, tokenUsage,
      text: view ? "발표를 고쳤습니다." : deck.changed ? revisedText(deck) : `「${deck.title}」 발표 ${pages.length}쪽을 만들었습니다.`,
      draft: {
        kind: "deck", mode, title: deck.title, look: deck.look, ...(dress && { dress }), ...(redress && { restyle: true }), pages,
        ...(view && { edits: { key: view.key, ops }, skipped: [...deck.problems, ...missed] }),
        checks: plainChecks(deck.checks, DECK_NAMES, `${request}\n${source}`),
        // 견줄 자료가 있을 때만 거기 없는 수를 짚는다. 사진 안의 수는 읽을 수 없어 짚지 않는다.
        numbers: (source || view || prior) && !hasImageAttachments(context) ? strangeNumbers([...editTexts(ops || []), ...newTexts(pages)], `${request}\n${source}\n${view ? viewWords(view) : ""}${prior ? priorWords(prior) : ""}`) : [],
        pictures: pictures.filter((picture) => picture?.user !== undefined).map(({ id, user: by, page }) => ({ id, by, page })),
      },
    };
  } catch (err) {
    if (!err.code) err.code = mapProviderError(err);
    record(false, err.code);
    throw err;
  }
};

registerDraftSkill(SKILL_IDS.DECK_DRAFT, { execute: executeDeckDraftSkill });
