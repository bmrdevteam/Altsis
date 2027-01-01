/**
 * site-draft: 요청과 자료로 홈페이지의 구역과 스타일을 정한다. 열린 홈페이지가 우리 스타일이면 할 일만 적어 고친다.
 * 그리는 것은 화면이 한다(frontend/src/components/samples/siteDraft.ts). 서버는 HTML을 만들지 않는다.
 */
import { AI_ERRORS, repairAndParseJson, truncateText } from "../../../aiPromptPolicy.js";
import { resolveModel, resolveProvider } from "../../../aiProvider.js";
import { logAIUsage } from "../../../aiUsage.js";
import { buildMultimodalUserContent, draftShape, givenYearsNote, namesTopic, say, shapeNote, topicAsk, topicAskRule } from "../../../aiAlterPublic.js";
import { loadSchoolTimeZone } from "../../../academyTimeZone.js";
import { picturesEnabled } from "../../../pictures/pixabay.js";
import { dayKey } from "../../../../utils/schoolTime.js";
import {
  assertVisionIfNeeded, findDraftPictures, findLook, hasImageAttachments, hideStrangeContacts, IMAGE_HINT, mapProviderError, mergeContextSourceText,
  mergeTokenUsage, pictureCredits, resolveSiteGuidelines, runEvaluationGeneration, SITE_LOOKS, SKILL_IDS, strangeNumbers,
} from "../../kernel/index.js";
import { plainChecks } from "../../kernel/checkSection.js";
import { readableAnswer } from "../../kernel/readableAnswer.js";
import { loadSkillBasis } from "../../../skillBasis.js";
import { registerDraftSkill } from "../../registry.js";
import { readSiteDraft, SITE_NAMES } from "./contract.js";
import { placePhotos, withoutFinds } from "./photos.js";
import { repairPrompt, SITE_SYSTEM, sitePrompt } from "./prompts.js";
import { readSiteView, siteViewText } from "./view.js";

const PROFILE = { feature: "site_draft", temperature: 0.6, maxTokens: 8192 };
/** 무엇에 관한 홈페이지인지가 아니라 만들 것의 종류를 말하는 낱말 */
const KIND_WORDS = "홈페이지 누리집 웹사이트 사이트 페이지 하나 한개 간단 간단한 멋진 멋지게 예쁜 예쁘게 새로 스타일";
const LIMITS = { source: 12000, request: 2000 };

const fail = (message, code, status) => Object.assign(new Error(message), { code, status });

export const executeSiteDraftSkill = async ({ academyId, user, academy, season, school, context = {}, message = "", onEvent }, deps = {}) => {
  const emit = typeof onEvent === "function" ? onEvent : () => {};
  const request = truncateText(String(message || "").trim(), LIMITS.request);
  const source = mergeContextSourceText(context, "", LIMITS.source);
  const view = readSiteView(context.siteView);
  const seen = view ? siteViewText(view) : "";
  const picked = findLook(SITE_LOOKS, context.siteLook);
  // 고른 형태의 짜임은 새로 만들 때만 보인다
  const shape = view ? null : draftShape("site", context.shape);
  const withPictures = context.sitePictures !== false && (deps.picturesEnabled || picturesEnabled)();
  const attachments = Array.isArray(context.attachments) ? context.attachments : [];
  if (!request && !source && !hasImageAttachments(context)) {
    throw fail("무엇을 알리는 홈페이지인지 적거나 자료를 붙여 주세요.", AI_ERRORS.NEEDS_INPUT, 400);
  }

  const provider = resolveProvider(academy.aiProvider);
  const modelName = resolveModel(provider, academy.aiModel);
  assertVisionIfNeeded(modelName, context);
  const guide = await resolveSiteGuidelines(academyId, school, season, context);
  const now = deps.now ?? new Date();
  const zone = await (deps.timeZone || loadSchoolTimeZone)(academyId);
  // 해를 모델이 셈하면 다음 해 축제를 지난해로 보고 맞는 요일을 틀렸다고 알린다(2026-12-27 스킬 측정 sk-site-festival 다섯 번).
  const today = [dayKey(now, zone), givenYearsNote(`${request}\n${source}`, now, zone)].filter(Boolean).join("\n");

  let tokenUsage = null;
  const generate = async (prompt) => {
    const generated = await runEvaluationGeneration({
      provider, apiKey: academy.aiApiKey, modelName, profile: PROFILE, systemInstruction: SITE_SYSTEM,
      messages: [{ role: "user", content: await buildMultimodalUserContent(prompt, attachments) }], onEvent: emit, progressLabel: say("think.label.siteWrite").text,
    });
    tokenUsage = mergeTokenUsage(tokenUsage, generated.tokenUsage);
    return generated.text || "";
  };
  const record = (success, errorCode) =>
    logAIUsage(academyId, { user, provider, model: modelName, feature: PROFILE.feature, success, errorCode, tokenUsage });

  try {
    const askTurn = { what: "홈페이지", hasTopic: namesTopic(request, KIND_WORDS), shape: shape?.name, writeMode: view ? "refine" : "create", sourceText: source, attachments };
    // 고른 바탕 자료는 새로 쓸 때만 본다
    const basis = view ? "" : await (deps.basis || loadSkillBasis)({ skill: SKILL_IDS.SITE_DRAFT, academyId, academy, user, season, school, context });
    const turn = { request, source: `${source}${basis}`.trim(), guide, view: seen, foreign: context.siteForeign === true, picked, today, schoolName: school?.schoolName || "", withPictures, shape: shapeNote("site", shape?.id) };
    const prompt = `${sitePrompt(turn)}
${hasImageAttachments(context) ? `\n${IMAGE_HINT}\n` : ""}${topicAskRule(context, askTurn)}`;
    emit("step", { message: view ? "AI가 홈페이지를 고치고 있습니다..." : "AI가 홈페이지를 쓰고 있습니다..." });
    const first = await generate(prompt);
    const base = { skill: SKILL_IDS.SITE_DRAFT, provider, modelName };
    const asked = topicAsk(context, askTurn, { record: () => record(true), text: first, ...base, tokenUsage });
    if (asked) return asked;
    const written = await readableAnswer(first, () => generate(prompt), context.aiTaskHandoff);

    const read = (text) => readSiteDraft(repairAndParseJson(text), view);
    let draft = read(written);
    if (draft.problems.length && !context.aiTaskHandoff) {
      const again = read(await generate(repairPrompt(prompt, repairAndParseJson(written), draft.problems)));
      if ((again.site || again.ops.length) && again.problems.length < draft.problems.length) draft = again;
    }

    const known = `${request}\n${source}\n${basis}\n${guide}\n${seen}\n${today}\n${school?.schoolName || ""}`;
    const safe = hideStrangeContacts({ site: draft.site, ops: draft.ops }, known);
    const { site, ops } = withoutFinds(safe);
    const asks = picked ?? findLook(SITE_LOOKS, draft.look);
    // 새로 만들 때는 늘 스타일이 있고, 고칠 때는 달라질 때만 보낸다.
    // 기본 모양에는 새 구역을 그릴 짜임이 없어 스타일을 입힌다.
    const needsLook = site || (!view?.look && ops.some(({ block }) => block));
    const chosen = asks ?? (needsLook ? view?.look ?? SITE_LOOKS[0] : null);
    const look = chosen && (site || chosen.id !== view?.look?.id) ? chosen.id : "";
    if (!site && !ops.length && !(view && look)) {
      if (!draft.say) throw fail("홈페이지를 만들지 못했습니다. 다시 시도해 주세요.", AI_ERRORS.EMPTY_RESPONSE, 502);
      record(true);
      return { ...base, tokenUsage, text: draft.say, draft: null };
    }

    const title = draft.title || site?.name || view?.name || "";
    const search = (wanted) => findDraftPictures(wanted, { academyId, orientation: "horizontal", emit }, deps);
    const placed = withPictures ? await placePhotos(safe, search) : { site, ops, pictures: [] };
    record(true);
    return {
      ...base, tokenUsage,
      text: site ? `「${title}」 홈페이지를 만들었습니다.` : "홈페이지를 고쳤습니다.",
      draft: {
        kind: "site", title, look, ...(site ? { site: placed.site } : { ops: placed.ops }),
        ...(placed.pictures.length && { pictures: pictureCredits(placed.pictures) }),
        checks: plainChecks(draft.checks, SITE_NAMES, `${request}\n${source}`), skipped: draft.problems,
        // 사진 안의 수는 읽을 수 없어 짚지 않는다.
        numbers: hasImageAttachments(context) ? [] : strangeNumbers(site ?? ops, known),
      },
    };
  } catch (err) {
    if (!err.code) err.code = mapProviderError(err);
    record(false, err.code);
    throw err;
  }
};

registerDraftSkill(SKILL_IDS.SITE_DRAFT, { execute: executeSiteDraftSkill });
