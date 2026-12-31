/**
 * 화면 스킬(칩으로 바로 부른 초안 스킬)의 공통 검사 층(AI 기능 세 갈래 계획 5단계).
 *
 * 전에는 초안 검토(지어낸 학교 사실·빠진 항목·지시문 새기·맞춤법을 코드가 먼저 찾고, 걸리면 한 번 고쳐 쓰기)가 에이전트 턴에만
 * 붙어 있었다(agent/postProcess/steps.js review-draft). 같은 문서를 칩으로 만들면 이 검사를 지나지 않아, 칩 초안과 에이전트
 * 초안의 품질이 달랐다. 이제 초안 스킬 실행 뒤에 같은 검토(alter/agent/reviewDraft.js)를 거친다.
 *
 * 비용: 검토는 코드 검사가 깨끗하면 모델을 부르지 않는다(reviewDraft의 static 길). 걸렸을 때만 학원 모델을 한 번 부르고,
 * 그 사용량은 이 턴 사용량에 더하고 기능 「skill_review」로 남긴다.
 * 근거: 화면이 보낸 자료(원본 글·첨부 글·지금 본문)는 사용자가 준 사실이라 검토가 지우지 않게 자료로 넘긴다.
 */
import { askLineFor, reviewDraft, reviewTarget } from "../alter/agent/reviewDraft.js";
import { calendarLines, issueDateLabel } from "../alter/core/koDates.js";
import { dateNotes } from "../alter/core/weekendFacts.js";
import { polishDraft } from "../alter/agent/outputCheck.js";
import { lengthLine, lengthMiss } from "../alter/core/docLength.js";
import { docFindings } from "./alterDocFindings.js";
import { fixActivityWords, fixDraftFields, hasFields } from "./alterDraftFields.js";
import { fixStrayScript } from "../alter/agent/strayScript.js";
import { exemplarLeaks } from "../alter/core/exemplars.js";
import { turnLanguage } from "../alter/agent/turnLanguage.js";
import { seoulNowLabel } from "./alterAgentProtocol.js";
import { generateText, resolveModel, resolveProvider } from "./aiProvider.js";
import { mergeTokenUsage } from "./aiDrafts/kernel/generation.js";
import { logAIUsage } from "./aiUsage.js";
import { schoolTimeZone } from "../utils/schoolTime.js";

const REVIEW_MAX_TOKENS = 6000;
const EVIDENCE_CHARS = 4000;

/** 문서 초안에서 코드가 찾은 틀린 셈·날짜와 벗어난 분량(에이전트의 write_document와 같은 확인). */
const wrongIn = (draft, { request, given = "", ...options }) =>
  draft?.kind === "document" ? [...docFindings(draft.content, { ...options, request }), ...exemplarLeaks(draft.content, `${request}\n${given}`), lengthLine(lengthMiss(request, draft.content, draft.title))].filter(Boolean) : [];

/** 화면이 보낸 자료 가운데 사용자가 준 글(검토가 「자료에 없는 사실」로 지우면 안 되는 것). */
export const screenEvidence = (context = {}) => {
  const attachments = (Array.isArray(context.attachments) ? context.attachments : []).map((one) => (typeof one?.text === "string" ? one.text : ""));
  return [context.sourceText, context.currentContent, context.currentDescription, context.documentText, ...attachments]
    .map((one) => String(one || "").trim().slice(0, EVIDENCE_CHARS))
    .filter(Boolean);
};

/** 학원 모델로 검토 한 번. 키가 없으면 null(검토는 코드 검사만). */
const reviewGenerator = ({ academyId, academy, user, onUsage, deps }) => {
  if (!academy?.aiApiKey) return null;
  const provider = resolveProvider(academy.aiProvider);
  const model = resolveModel(provider, academy.aiModel);
  return async (turn) => {
    const out = await (deps.generateText || generateText)({
      provider,
      apiKey: academy.aiApiKey,
      model,
      systemInstruction: turn.systemInstruction,
      messages: turn.messages,
      temperature: 0.2,
      maxTokens: REVIEW_MAX_TOKENS,
    });
    onUsage(out?.tokenUsage || null);
    (deps.logAIUsage || logAIUsage)(academyId, { user, provider, model, feature: "skill_review", success: Boolean(out?.text), tokenUsage: out?.tokenUsage });
    return { text: out?.text || "" };
  };
};

/**
 * 초안 스킬의 턴 결과(registry toSkillTurnResult)를 검토해 돌려준다. 검토할 본문이 없는 초안(응답 칸·학습계획서·양식·점검)은 그대로.
 * @param {{ academyId: string, academy: object, user: object, school?: object, context?: object, message: string, onEvent?: Function, now?: Date }} env
 * @param {object} result
 */
export const checkSkillDraft = async (env, result, deps = {}) => {
  const fields = hasFields(result?.draft);
  const activity = result?.draft?.kind === "activity" && result.draft.writeMode !== "refine";
  if (!result?.draft || (!fields && !activity && !reviewTarget(result.draft))) return result;
  const now = env.now || new Date();
  const zone = schoolTimeZone({ academy: env.academy });
  let usage = null;
  const generate = reviewGenerator({ ...env, deps, onUsage: (one) => (usage = mergeTokenUsage(usage, one)) });
  if (!generate) return result;
  const known = screenEvidence(env.context || {}).join("\n");
  const given = `${known}\n${env.school?.schoolName ?? ""}\n${env.user?.userName ?? ""}`;
  // 칸으로 된 초안은 칸을 고친다. 글 검토가 고쳐 쓴 본문은 칸으로 되돌릴 수 없어 부르지 않고, 물을 것만 찾는다.
  const settled = activity ? await fixActivityWords(result.draft, { message: `${env.message}\n${known}`, generate }) : fields ? await fixDraftFields(result.draft, { message: env.message, known, generate, now, zone }) : result.draft;
  const spent = () => (usage ? { tokenUsage: mergeTokenUsage(result.tokenUsage || null, usage) } : {});
  const target = reviewTarget(settled);
  if (!target) return { ...result, draft: settled, ...spent() };
  // 새로 쓴 글은 에이전트 초안과 같은 손질(요일 맞추기·붙이기)을 거친다. 다듬기는 말하지 않은 줄을 건드리지 않는다.
  const polish = (draft) => (!fields && draft.kind === "document" && draft.writeMode !== "refine" ? polishDraft(draft, { now, zone, request: env.message }) : draft);
  const first = polish(settled);
  // 다듬기의 바탕이 된 문서. 검토는 바뀐 줄만 보고, 원래 있던 날짜와 시각을 근거 없다고 지우지 못한다(근거로 싣는 글은 앞 4,000자뿐이다).
  const prior = settled.kind === "document" && settled.writeMode === "refine" ? String(env.context?.currentContent || "") : "";
  const reviewed = await reviewDraft({
    draft: first,
    request: env.message,
    generate: fields ? async () => null : generate,
    emit: typeof env.onEvent === "function" ? env.onEvent : undefined,
    facts: {
      today: `${seoulNowLabel(now, zone)}\n${calendarLines(now, { zone })}`,
      schoolName: String(env.school?.schoolName || ""),
      issueDate: issueDateLabel(now, zone),
      evidence: screenEvidence(env.context || {}),
      ...(prior && { prior, settled: { files: [{ text: prior }] } }),
      wrong: wrongIn(first, { now, zone, request: env.message, given }),
    },
  });
  // 초안에 넣을 사실(문의처·신청 방법)이 요청에 없으면 본문에 자리표시를 두지 않고 답 끝에서 묻는다(에이전트와 같다).
  // 묻는 말의 언어도 에이전트 턴과 같은 함수가 정한다(alter/agent/turnLanguage.js, #2735).
  const askLine = askLineFor(reviewed.review, { reply: turnLanguage({ ctx: { academy: env.academy, user: env.user, pageContext: env.context }, input: { message: env.message } }) });
  const polished = reviewed.draft === first ? first : polish(reviewed.draft);
  // 섞인 다른 문자 낱말은 에이전트 초안과 같은 손질로 고친다(postProcess/steps.js). 없으면 모델을 부르지 않는다.
  const draft = fields ? polished : { ...polished, [target.field]: await fixStrayScript({ text: polished[target.field], message: `${env.message}\n${known}`, generate }) };
  const left = wrongIn(draft, { now, zone, request: env.message, given });
  const said = askLine && !String(result.text || "").includes(askLine) ? `${String(result.text || "").trim()}\n\n${askLine}`.trim() : result.text;
  // 주말 날짜는 에이전트의 write_document와 같이 짚는다(토요일 방학식을 말없이 옮긴 회의록, 2026-12-26 스킬 4~5차 sk-doc-minutes).
  const weekend = draft.kind === "document" ? dateNotes({ message: env.message, texts: [draft.content], now, zone }) : "";
  const checked = [left.length ? `확인할 것: ${left.join("; ")}` : "", weekend].filter(Boolean);
  const text = checked.length ? [String(said || "").trim(), ...checked].join("\n\n") : said;
  return { ...result, text, draft, ...spent() };
};
