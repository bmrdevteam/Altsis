/**
 * AI 작업 요청의 넓힌 일(2026-12-19 선생님: 활동 응답·그림·웹 조사, 그리고 시간표·학습계획서·출력 양식). 「교사만」.
 *
 * 스킬 길(응답·학습계획서·양식)은 일마다 요청문을 새로 짜지 않는다. 그 화면의 초안 스킬을 그대로 돌리되, 모델 자리에
 * 「붙잡기」를 끼워(services/modelStandIn.js) 스킬이 모델에게 보내려던 말(역할·자료·출력 형식)을 요청으로 쓴다.
 * 답을 받으면 같은 스킬을 다시 돌리고 모델 자리에 그 답을 넣는다. 그래서 바깥 AI의 답도 Alter의 답과 같은 해석·검사·
 * 확인 카드를 지난다(저장이 큰 양식·학습계획서도 확인을 눌러야 저장된다). 다시 돌릴 재료(스킬·화면 문맥·말)와
 * 이름 별칭 표는 요청 말에 숨겨 둔다(AlterMessage.aiTaskReplay, 기록 목록에 싣지 않음).
 */
import mongoose from "mongoose";
import { AI_TASK_FORM_TYPES, AI_TASK_KINDS, aliasOutgoing, restoreAliases } from "../alter/aiTask/contract.js";
import { cleanAnswer } from "../alter/aiTask/answer.js";
import { imageRequestText, readImageAnswer, readResearchAnswer, researchRequestText, skillRequestText, skillRulesText } from "../alter/aiTask/kinds.js";
import { toPublicAlterError } from "../alter/core/errors.js";
import { IMAGE_BYTES_MAX } from "../alter/core/limits.js";
import { AlterMessage } from "../models/index.js";
import { runAlterSkill } from "./aiSkills.js";
import { storeGeneratedImage } from "./alterImage.js";
import { captureFirstCall, replyWith, withModelStandIn } from "./modelStandIn.js";

const plain = (text, extra = {}) => ({ skill: "agent", text, review: null, draft: null, tokenUsage: null, links: [], confirmation: null, ...extra });

/** 맡긴 일의 이름(양식은 종류까지). */
export const kindLabel = (kind, formType) => (kind === "form" && AI_TASK_FORM_TYPES[formType]) || AI_TASK_KINDS[kind]?.label || "작업";

/** 스킬을 돌릴 화면 문맥: 바깥 AI에 한 번에 맡기는 표시와, 양식이면 고른 종류. */
const skillContext = (kind, mode, context) => ({
  ...context,
  aiTaskHandoff: true,
  ...(kind === "form" && AI_TASK_FORM_TYPES[mode?.formType] ? { formType: mode.formType } : {}),
});

/**
 * 넓힌 일의 요청 만들기. 스킬 길에서 스킬이 모델 없이 끝나면(예: 고르는 칸만) 그 결과를 그대로 돌려준다(direct).
 * @returns {Promise<{ aiTask: object, replay?: object, masked: number } | { direct: object }>}
 */
export const buildKindRequest = async ({ academyId, user, seasonId, kind, mode, message, history, context, said, code, names }, deps = {}) => {
  const meta = AI_TASK_KINDS[kind];
  const title = `${kindLabel(kind, mode?.formType)}${said ? ` · ${said.slice(0, 30)}` : ""}`;
  const base = { code, kind, title, createdAt: new Date().toISOString(), ...(kind === "form" && mode?.formType ? { formType: mode.formType } : {}) };
  if (meta.via === "image") return { aiTask: { ...base, text: imageRequestText({ code, said }), files: [] }, masked: 0 };
  if (meta.via === "research") return { aiTask: { ...base, text: researchRequestText({ code, said }), files: [] }, masked: 0 };
  const ctx = skillContext(kind, mode, context);
  const capture = captureFirstCall();
  let call = null;
  try {
    const direct = await withModelStandIn(capture, () =>
      (deps.runSkill || runAlterSkill)({ academyId, user, skill: meta.skill, seasonId, context: ctx, message, history })
    );
    if (!capture.captured) return { direct };
  } catch (err) {
    // 스킬이 붙잡기 오류를 제 오류로 감싸 던져도 붙잡은 말이 있으면 요청을 만든다. 그 밖의 오류(권한·화면 없음)는 그대로.
    if (!capture.captured) throw err;
  }
  call = capture.captured;
  const aliases = {};
  const rules = aliasOutgoing(skillRulesText({ code, call }), names, aliases);
  const ask = aliasOutgoing(skillRequestText({ code, label: kindLabel(kind, mode?.formType), said }), names, aliases);
  return {
    aiTask: { ...base, title: aliasOutgoing(title, names, aliases).text, text: ask.text, files: [{ name: "작성 규칙.txt", text: rules.text, role: "rules" }] },
    replay: { skill: meta.skill, seasonId: String(seasonId || ""), context: ctx, message, aliases },
    masked: rules.masked + ask.masked,
  };
};

/** 다시 돌릴 재료를 요청 말에 숨겨 둔다(턴 처리기가 저장한 뒤 부른다). */
export const keepReplay = (academyId, messageId, replay) =>
  replay && mongoose.isValidObjectId(String(messageId || ""))
    ? AlterMessage(academyId).updateOne({ _id: messageId }, { $set: { aiTaskReplay: replay } })
    : null;

/**
 * 넓힌 일의 답 읽기. 스킬 길은 같은 스킬을 답으로 다시 돌린다. 웹 조사는 글과 출처, 그림은 파일.
 * @returns {Promise<{ result: object } | { error: string } | null>} 넓힌 일이 아니면 null
 */
export const readKindAnswer = async ({ academyId, user, task, text, image, replay, conversationId }, deps = {}) => {
  const meta = AI_TASK_KINDS[task?.kind];
  if (!meta || meta.via === "reader") return null;
  if (meta.via === "image") {
    const read = readImageAnswer(image, IMAGE_BYTES_MAX);
    if (read.error) return read;
    const stored = await (deps.storeImage || storeGeneratedImage)({ academyId, userId: user._id, bytes: read.bytes, mimeType: read.mimeType });
    if (!stored?.ok) return { error: "그림을 학교 저장소에 올리지 못했어요. 잠시 뒤 다시 가져와 주세요." };
    const kb = Math.ceil(read.bytes.length / 1024).toLocaleString("ko-KR");
    return { result: plain(`AI가 그린 그림을 받았어요(${kb}KB).`, { images: [{ key: stored.key, url: stored.url, mimeType: stored.mimeType, alt: task.title || "AI가 그린 그림" }] }) };
  }
  if (meta.via === "research") {
    const read = readResearchAnswer(text);
    if (read.error) return read;
    return { result: plain(`AI가 조사한 것을 받았어요. ${read.read}.\n\n${read.body}`) };
  }
  if (!replay?.skill) return { error: "이 요청을 다시 읽을 재료가 없어요. 「AI 작업 요청」을 다시 만들어 주세요." };
  const answer = restoreAliases(cleanAnswer(text), replay.aliases);
  if (!answer) return { error: "가져올 답변이 비어 있어요. 앱의 답변을 복사한 뒤 다시 눌러 주세요." };
  try {
    const result = await withModelStandIn(replyWith(answer), () =>
      (deps.runSkill || runAlterSkill)({ academyId, user, skill: replay.skill, seasonId: replay.seasonId, context: { ...replay.context, ...(conversationId ? { conversationId: String(conversationId) } : {}) }, message: replay.message, history: [] })
    );
    const label = kindLabel(task.kind, task.formType);
    const draft = result?.draft ? { ...result.draft, source: "aiTask" } : result?.draft;
    return { result: { ...result, draft, text: `AI가 쓴 ${label} 초안을 받았어요.${result?.text ? `\n\n${result.text}` : ""}` } };
  } catch (err) {
    return { error: toPublicAlterError(err).message || "답변을 초안으로 읽지 못했어요. 앱에 작성 규칙의 출력 형식대로 다시 달라고 해 주세요." };
  }
};
