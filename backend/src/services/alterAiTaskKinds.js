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
import { AI_TASK_FORM_TYPES, AI_TASK_KINDS, hideOutgoing, restoreAliases } from "../alter/aiTask/contract.js";
import { imageParts, readImageAnswer, readResearchAnswer, researchParts, skillAnswerBody, skillParts } from "../alter/aiTask/kinds.js";
import { assembleRequest, missingText } from "../alter/aiTask/bundle.js";
import { taskTitle } from "../alter/aiTask/request.js";
import { leftoverAliases } from "../alter/aiTask/people.js";
import { ALTER_SAFETY_ETHICS, ALTER_SAFETY_ETHICS_STAFF, buildAlterChatPageData } from "./alterCorePrompt.js";
import { toPublicAlterError } from "../alter/core/errors.js";
import { IMAGE_BYTES_MAX } from "../alter/core/limits.js";
import { AlterMessage } from "../models/index.js";
import { runAlterSkill } from "./aiSkills.js";
import { storeGeneratedImage } from "./alterImage.js";
import { captureFirstCall, replyWith, withModelStandIn } from "./modelStandIn.js";

const plain = (text, extra = {}) => ({ skill: "agent", text, review: null, draft: null, tokenUsage: null, links: [], confirmation: null, ...extra });

/** 맡긴 일의 이름(양식은 종류까지). */
export const kindLabel = (kind, formType) => (kind === "form" && AI_TASK_FORM_TYPES[formType]) || AI_TASK_KINDS[kind]?.label || "작업";

/** 응답 초안 칸 값(「AI로 고치기」로 넘어온 것). 문자열 열쇠의 값만, 칸 100개까지. */
const draftValuesOf = (mode) => {
  const raw = mode?.draftValues;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const entries = Object.entries(raw).filter(([key]) => typeof key === "string" && key).slice(0, 100);
  return entries.length ? Object.fromEntries(entries) : null;
};

/**
 * 스킬을 돌릴 화면 문맥: 바깥 AI에 한 번에 맡기는 표시와, 양식이면 고른 종류.
 * 응답 초안 아래 「AI로 고치기」면 그 초안 값을 지금 응답으로 두고 다듬기로 돌린다(아직 양식에 넣지 않은 초안도 고칠 거리가 된다).
 */
const skillContext = (kind, mode, context) => {
  const draft = kind === "response" ? draftValuesOf(mode) : null;
  return {
    ...context,
    aiTaskHandoff: true,
    ...(kind === "form" && AI_TASK_FORM_TYPES[mode?.formType] ? { formType: mode.formType } : {}),
    ...(draft ? { currentResponses: { ...(context?.currentResponses || context?.responses || {}), ...draft }, writeMode: "refine" } : {}),
  };
};

/**
 * 열린 화면의 자료(화면이 보낸 chatSnapshot). 그림·웹 조사·문서·활동 요청에 「자료」로 싣는다. 스킬 길은 스킬이 이미 싣는다.
 * @returns {{ label: string, text: string } | null}
 */
export const screenMaterial = (context = {}) => {
  const text = buildAlterChatPageData(context?.chatSnapshot, { dataExpand: false });
  if (!text) return null;
  const where = String(context?.label || context?.contextLabel || "").trim();
  return { label: where ? `이 화면: ${where}` : "이 화면", text };
};

/**
 * 바깥 AI에 보낼 스킬 시스템 지시. Alter 대화용 안전 지침(학생·교직원 대상 말투)은 교사가 쓰는 AI 앱에 맞지 않고
 * 요청을 길게 만들 뿐이라 뺀다(2026-12-20 기안문 요청 품질). 스킬의 역할·출력 규칙은 그대로 둔다.
 */
export const handoffInstruction = (text) =>
  [ALTER_SAFETY_ETHICS, ALTER_SAFETY_ETHICS_STAFF].reduce((out, block) => out.split(block).join(""), String(text || "")).trim();

/** 묶음을 짓고 사람을 가린다(별칭은 aliases에 쌓임). 빠진 칸이 있으면 요청 대신 알리는 말을 돌려준다. */
const assembled = (parts, { code, people, aliases }) => {
  const built = assembleRequest({ code, ...parts });
  if (built.missing) return { direct: plain(missingText(built.missing)) };
  const hidden = hideOutgoing(built.text, people, aliases);
  return { text: hidden.text, sections: built.sections, masked: hidden.masked };
};

/**
 * 넓힌 일의 요청 만들기. 모든 길이 요청 묶음(alter/aiTask/bundle.js) 하나를 지나 글 하나로 나간다(2026-12-20 1a).
 * 스킬 길에서 스킬이 모델 없이 끝나면(예: 고르는 칸만) 그 결과를 그대로 돌려준다(direct).
 * @returns {Promise<{ aiTask: object, replay?: object, masked: number } | { direct: object }>}
 */
export const buildKindRequest = async ({ academyId, user, seasonId, kind, mode, message, history, context, said, code, people }, deps = {}) => {
  const meta = AI_TASK_KINDS[kind];
  const title = `${kindLabel(kind, mode?.formType)}${said ? ` · ${taskTitle(said.split("\n"))}` : ""}`; // 선생님 말 가운데 가장 긴 줄
  const base = { code, kind, title, createdAt: new Date().toISOString(), ...(kind === "form" && mode?.formType ? { formType: mode.formType } : {}) };
  const aliases = {};
  if (meta.via === "image" || meta.via === "research") {
    const screen = screenMaterial(context);
    const out = assembled((meta.via === "image" ? imageParts : researchParts)({ said, screen }), { code, people, aliases });
    if (out.direct) return out;
    return {
      aiTask: { ...base, title: hideOutgoing(title, people, aliases).text, text: out.text, sections: out.sections, files: [] },
      replay: { aliases },
      masked: out.masked,
    };
  }
  const ctx = skillContext(kind, mode, context);
  const capture = captureFirstCall();
  try {
    const direct = await withModelStandIn(capture, () =>
      (deps.runSkill || runAlterSkill)({ academyId, user, skill: meta.skill, seasonId, context: ctx, message, history })
    );
    if (!capture.captured) return { direct };
  } catch (err) {
    // 스킬이 붙잡기 오류를 제 오류로 감싸 던져도 붙잡은 말이 있으면 요청을 만든다. 그 밖의 오류(권한·화면 없음)는 그대로.
    if (!capture.captured) throw err;
  }
  const out = assembled(skillParts({ label: kindLabel(kind, mode?.formType), said, call: { ...capture.captured, systemInstruction: handoffInstruction(capture.captured.systemInstruction) } }), { code, people, aliases });
  if (out.direct) return out;
  return {
    aiTask: { ...base, title: hideOutgoing(title, people, aliases).text, text: out.text, sections: out.sections, files: [] },
    replay: { skill: meta.skill, seasonId: String(seasonId || ""), context: ctx, message, aliases },
    masked: out.masked,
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
    const read = readResearchAnswer(restoreAliases(text, replay?.aliases));
    if (read.error) return read;
    return { result: plain(`AI가 조사한 것을 받았어요. ${read.read}.\n\n${read.body}`) };
  }
  if (!replay?.skill) return { error: "이 요청을 다시 읽을 재료가 없어요. 「AI 작업 요청」을 다시 만들어 주세요." };
  const answer = restoreAliases(skillAnswerBody(text), replay.aliases);
  if (!answer) return { error: "가져올 답변이 비어 있어요. 앱의 답변을 복사한 뒤 다시 눌러 주세요." };
  try {
    const result = await withModelStandIn(replyWith(answer), () =>
      (deps.runSkill || runAlterSkill)({ academyId, user, skill: replay.skill, seasonId: replay.seasonId, context: { ...replay.context, ...(conversationId ? { conversationId: String(conversationId) } : {}) }, message: replay.message, history: [] })
    );
    const label = kindLabel(task.kind, task.formType);
    const draft = result?.draft ? { ...result.draft, source: "aiTask" } : result?.draft;
    // 되돌릴 표에 없는 별칭 꼴이 답에 남으면 알린다(앞 요청에서 넘어온 「학생1」 등, 2026-12-22 #DPNVR).
    const left = leftoverAliases(answer, replay.aliases);
    const leftNote = left.length ? `\n\n${left.map((a) => `「${a}」`).join("·")}은 원래 이름을 찾지 못해 그대로 두었어요. 초안에서 고쳐 주세요.` : "";
    return { result: { ...result, draft, text: `AI가 쓴 ${label} 초안을 받았어요.${result?.text ? `\n\n${result.text}` : ""}${leftNote}` } };
  } catch (err) {
    return { error: toPublicAlterError(err).message || "답변을 초안으로 읽지 못했어요. 앱에 작성 규칙의 출력 형식대로 다시 달라고 해 주세요." };
  }
};
