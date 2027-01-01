/**
 * sheet-draft: 요청과 지금 시트로 시트에 할 일을 적는다. 넣는 것과 셈은 화면의 시트가 한다(frontend/src/components/sheetBook/sheetDraft.ts).
 * 걸린 것이 있으면 까닭을 붙여 한 번 다시 받고, 그래도 걸린 것은 빼고 확인할 것에 적는다.
 */
import { AI_ERRORS, repairAndParseJson, truncateText } from "../../../aiPromptPolicy.js";
import { resolveModel, resolveProvider } from "../../../aiProvider.js";
import { logAIUsage } from "../../../aiUsage.js";
import {
  buildMultimodalUserContent, draftShape, hidePeople, namesTopic, peopleList, restoreAliases, say, shapeNote, topicAsk, topicAskRule,
} from "../../../aiAlterPublic.js";
import { loadSchoolTimeZone } from "../../../academyTimeZone.js";
import { dayKey } from "../../../../utils/schoolTime.js";
import {
  assertVisionIfNeeded, DOC_LOOKS, findLook, hasImageAttachments, IMAGE_HINT, mapProviderError, mergeContextSourceText, mergeTokenUsage,
  resolveSheetGuidelines, runEvaluationGeneration, SKILL_IDS,
} from "../../kernel/index.js";
import { plainChecks } from "../../kernel/checkSection.js";
import { readableAnswer } from "../../kernel/readableAnswer.js";
import { loadSkillBasis } from "../../../skillBasis.js";
import { registerDraftSkill } from "../../registry.js";
import { figureValues } from "./calc.js";
import { readSheetDraft, SHEET_LIMITS, SHEET_NAMES, SHEET_PLACES, unknownNumbers } from "./contract.js";
import { priorSheetText } from "./named.js";
import { pagesPrompt } from "./pagePrompt.js";
import { readSheetPages } from "./pages.js";
import { repairPrompt, SHEET_SYSTEM, sheetPrompt } from "./prompts.js";
import { isBlankView, readView, viewText } from "./view.js";

const PROFILE = { feature: "sheet_draft", temperature: 0.2, maxTokens: 8192 };
/** 무엇에 관한 표인지가 아니라 만들 것의 종류를 말하는 낱말 */
const KIND_WORDS = "시트 엑셀 스프레드시트 표로 표를 도표 하나 한개 간단 새로 수식 함수";
const LIMITS = { source: 12000, request: 2000 };

const fail = (message, code, status) => Object.assign(new Error(message), { code, status });

/** 시트에 할 일이나 답할 말, 갈아입힐 스타일이 든 답인가 */
const holdsSheet = (answer) => answer?.pages?.length || answer?.ops?.length || answer?.say || (answer?.ops && answer.look);

/** 모델에 보내기 전에 가릴 이 학원 사람들 */
const schoolPeople = async (academyId) => {
  const { User } = await import("../../../../models/index.js");
  const users = await User(academyId).find({}).select("userName userId").limit(20000).lean();
  return peopleList(users.map(({ userName, userId }) => ({ name: userName, userId })));
};

/** 새 시트에 만들기로 했으면 시트부터 연다. */
const inPlace = (ops, place, name) =>
  place === "new" && ops.length && ops[0].op !== "sheet" ? [{ op: "sheet", name: name.slice(0, SHEET_LIMITS.name) }, ...ops] : ops;

export const executeSheetDraftSkill = async ({ academyId, user, academy, season, school, context = {}, message = "", onEvent }, deps = {}) => {
  const emit = typeof onEvent === "function" ? onEvent : () => {};
  const place = SHEET_PLACES.includes(context.sheetPlace) ? context.sheetPlace : "here";
  const request = truncateText(String(message || "").trim(), LIMITS.request);
  const view = readView(context.sheetView);
  const source = truncateText([context.aiTaskHandoff ? "" : priorSheetText(context.priorSheet), mergeContextSourceText(context, "", LIMITS.source)].filter(Boolean).join("\n\n"), LIMITS.source);
  const fresh = isBlankView(view) || place === "new";
  // 견본 스타일로 만드는가. 고칠 때는 스타일을 입은 시트이거나 선생님이 골랐을 때만
  const { sheetLook } = context;
  const picked = findLook(DOC_LOOKS, sheetLook);
  const styled = typeof sheetLook === "string" && sheetLook !== "plain" && (fresh || view.wears || picked) ? { picked, wears: view.wears } : null;
  const inPages = fresh && !!styled;
  // 고른 형태의 짜임은 새로 만들 때만 보인다
  const shape = fresh && !context.priorSheet ? draftShape("sheet", context.shape) : null;
  const attachments = Array.isArray(context.attachments) ? context.attachments : [];
  if (!request && !source && !hasImageAttachments(context)) {
    throw fail("시트에 할 일을 적거나 자료를 붙여 주세요.", AI_ERRORS.NEEDS_INPUT, 400);
  }

  const provider = resolveProvider(academy.aiProvider);
  const modelName = resolveModel(provider, academy.aiModel);
  assertVisionIfNeeded(modelName, context);
  const guide = await resolveSheetGuidelines(academyId, school, season, context);
  const today = dayKey(new Date(), await (deps.timeZone || loadSchoolTimeZone)(academyId));

  let tokenUsage = null;
  const generate = async (content) => {
    const generated = await runEvaluationGeneration({
      provider, apiKey: academy.aiApiKey, modelName, profile: PROFILE, systemInstruction: SHEET_SYSTEM,
      messages: [{ role: "user", content }], onEvent: emit, progressLabel: say("think.label.sheetWrite").text,
    });
    tokenUsage = mergeTokenUsage(tokenUsage, generated.tokenUsage);
    return generated.text || "";
  };
  const record = (success, errorCode) =>
    logAIUsage(academyId, { user, provider, model: modelName, feature: PROFILE.feature, success, errorCode, tokenUsage });

  try {
    const basis = await (deps.basis || loadSkillBasis)({ skill: SKILL_IDS.SHEET_DRAFT, academyId, academy, user, season, school, context });
    const known = `${request}\n${source}\n${basis}\n${viewText(view)}`;
    // 시트에는 명렬표가 많다. 이름은 바꿔 보내고 답에서 되돌린다(다른 AI 앱에 맡길 때는 그 길이 가린다).
    const people = context.aiTaskHandoff ? [] : await (deps.people || schoolPeople)(academyId);
    const aliases = {};
    const hide = (text) => hidePeople(text, people, aliases).text;
    const askTurn = { what: "시트", hasTopic: namesTopic(request, KIND_WORDS), shape: shape?.name, writeMode: isBlankView(view) ? "create" : "refine", sourceText: source, attachments };
    const turn = { request: hide(request), source: hide(`${source}${basis}`.trim()), view: hide(viewText(view)), guide, today, styled, shape: shapeNote("sheet", shape?.id) };
    const prompt = `${inPages ? pagesPrompt(turn) : sheetPrompt({ ...turn, blank: isBlankView(view), place })}
${hasImageAttachments(context) ? `\n${IMAGE_HINT}\n` : ""}${topicAskRule(context, askTurn)}`;
    emit("step", { message: "AI가 시트를 쓰고 있습니다..." });
    const content = await buildMultimodalUserContent(prompt, attachments);
    const first = await generate(content);
    const base = { skill: SKILL_IDS.SHEET_DRAFT, provider, modelName };
    const asked = topicAsk(context, askTurn, { record: () => record(true), text: first, ...base, tokenUsage });
    if (asked) return asked;
    const written = await readableAnswer(first, () => generate(content), context.aiTaskHandoff, holdsSheet);

    const names = view.sheets.map(({ name }) => name).filter((name) => place === "new" || name !== view.active);
    const read = (text) => {
      const answer = repairAndParseJson(restoreAliases(text, aliases));
      return inPages ? readSheetPages(answer, { place, names }) : readSheetDraft(answer);
    };
    let draft = read(written);
    if (draft.problems.length && !context.aiTaskHandoff) {
      emit("step", { message: say("think.sheetRepair").text });
      const answer = repairAndParseJson(written);
      const again = await generate(await buildMultimodalUserContent(repairPrompt(prompt, answer, draft.problems.map(hide)), attachments)).then(read);
      if (again.ops.length && again.problems.length <= draft.problems.length) draft = again;
    }
    /** 화면이 입힐 스타일: 새로 만든 것의 스타일이거나, 열린 시트의 새 표와 갈아입힐 스타일 */
    const dress = styled && (picked ?? findLook(DOC_LOOKS, draft.dress) ?? view.wears ?? DOC_LOOKS[0]).id;
    const redress = !fresh && !!view.wears && !!dress && dress !== view.wears.id;
    if (!draft.ops.length && !redress && draft.say) {
      record(true);
      return { ...base, tokenUsage, text: draft.say, draft: null };
    }
    if ((!draft.ops.length && !redress) || draft.broken) throw fail("시트를 만들지 못했습니다. 다시 시도해 주세요.", AI_ERRORS.EMPTY_RESPONSE, 502);

    // 스타일만 갈아입힌 시트는 이름이 그대로다: 모델이 「환경 동아리 장부 스타일 변경」이라 적어 냈다.
    const title = (draft.ops.length && draft.title) || view.active || draft.title;
    record(true);
    // 초안 본문은 에이전트에게 가지 않는다. 셈한 값을 주지 않으면 「남은 돈은 답에도 적어 줘」에 답하지 못한다.
    const values = inPages ? figureValues(draft.ops.flatMap(({ page }) => (page ? [page] : []))) : [];
    return {
      ...base, tokenUsage,
      text: fresh ? `「${title}」 시트를 만들었습니다.${values.length ? ` 셈한 값은 ${values.join(", ")}입니다.` : ""}` : "시트를 고쳤습니다.",
      draft: {
        kind: "sheet", place, ...(fresh && { fresh }), title, ...(dress && { dress }), ...(redress && { restyle: true }), ops: inPages ? draft.ops : inPlace(draft.ops, place, title),
        checks: plainChecks(draft.checks, SHEET_NAMES, known),
        skipped: draft.problems,
        // 사진 안의 수는 읽을 수 없어 짚지 않는다.
        numbers: hasImageAttachments(context) ? [] : unknownNumbers(draft.ops, known),
      },
    };
  } catch (err) {
    if (!err.code) err.code = mapProviderError(err);
    record(false, err.code);
    throw err;
  }
};

registerDraftSkill(SKILL_IDS.SHEET_DRAFT, { execute: executeSheetDraftSkill });
