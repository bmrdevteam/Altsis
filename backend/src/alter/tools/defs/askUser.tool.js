/**
 * 되묻기 카드. 일을 하는 데 꼭 필요한 정보나 허락이 없을 때, 짐작하거나 "할 수 없어요"로 끝내지 않고
 * 선택지 카드로 묻는다(피클 방식). 카드를 보이면 그 턴은 멈추고, 사용자가 고른 답이 다음 메시지로 온다.
 * 저장하지 않는다.
 */

import { clipWords } from "../../core/text.js";
import { saidOf } from "../../core/say.js";
import crypto from "crypto";
import { z } from "zod";
import { GIVEN_MATERIAL_NO_ASK, givesMaterialToReview } from "../../core/adviceContract.js";
import { DECIDE_FOR_ME_NO_ASK } from "../../core/decideForMe.js";
import { defineTool } from "../defineTool.js";
import { chatOnly } from "../lib/chatOnly.js";
import { filingFirst } from "../lib/filingGuard.js";
import { boardAskFirst } from "../lib/boardAskGuard.js";
import { givenAskFirst } from "../lib/givenAskGuard.js";
import { candidatePoolLine } from "../lib/candidates.js";

const option = z
  .object({
    label: z.string().min(1).max(60),
    description: z.string().max(120).optional(),
    // 보기가 가리키는 대상 id. 설명은 싣지 않는다(매 턴 실리는 도구라 글자 수를 아낌). 쓰는 곳은 조회 결과가 알려 준다.
    ref: z.string().max(40).optional(),
  })
  .strict();

const clean = (value, max) => String(value || "").replace(/\s+/g, " ").trim().slice(0, max);
/**
 * 한도를 넘은 물음을 보일 수 있게 줄인다: 물음표로 끝나는 마지막 문장(실제 물음)은 지키고, 앞의 상황 설명을 낱말 사이에서 끊어 줄임표를 붙인다.
 * 물음 문장이 없거나 그 문장만으로 넘치면 낱말 사이에서 끊는다. 말없이 글자 수로 자르지 않는다(#2754).
 */
export const fitQuestion = (value, max = LIMITS.question) => {
  const text = squash(value);
  if (text.length <= max) return text;
  const sentences = text.split(/(?<=[.!?。？！])\s+/);
  const at = sentences.findLastIndex((one) => /[?？]["')\]”’]*$/.test(one));
  if (at < 0 || sentences[at].length > max) return clipWords(at < 0 ? text : sentences[at], max);
  const lead = sentences.slice(0, at).join(" ");
  const room = max - sentences[at].length - 1;
  return lead && room >= 20 ? `${clipWords(lead, room)} ${sentences[at]}` : sentences[at];
};
const LIMITS = { question: 200, label: 60, description: 120 };
/** 도구에 넣는 목록 꼴(["월 3교시"])은 값만 남긴다. 보기 설명에 그대로 보였다(#2754). */
const plainList = (text) => text.replace(/\[\s*("[^"[\]]*"(?:\s*,\s*"[^"[\]]*")*)\s*\]/g, (_, items) => items.replace(/"/g, ""));
const squash = (value) => plainList(String(value || "").replace(/\s+/g, " ").trim());
/**
 * 물음·보기가 카드 한도를 넘으면 자르지 않고 줄여 다시 쓰게 하는 까닭 문장, 아니면 "". 한 턴에 한 번만 돌려보낸다(handler).
 * 예전에는 말없이 잘라 물음 자체가 빠진 카드가 나갔다(「…shows no students left to grade,」에서 끝남, #2754).
 */
export const tooLongNote = (args = {}) => {
  const long = [];
  if (squash(args.question).length > LIMITS.question) long.push(`question ${LIMITS.question}자`);
  for (const item of Array.isArray(args.options) ? args.options : []) {
    if (squash(item?.label).length > LIMITS.label) long.push(`보기 label ${LIMITS.label}자`);
    if (squash(item?.description).length > LIMITS.description) long.push(`보기 description ${LIMITS.description}자`);
  }
  if (!long.length) return "";
  return `카드를 보이지 않았습니다. 글이 한도를 넘었습니다(${[...new Set(long)].join(", ")}). 자르지 말고, 물음은 무엇을 고르는지 한 문장으로 먼저 쓰고 상황 설명은 줄여 같은 도구를 다시 부르세요.`;
};

// 후보 수 줄은 후보 사실과 같은 곳(lib/candidates.js)에 둔다. 후처리 candidate-card도 같은 줄을 쓴다.
export { candidatePoolLine };

/** 질문이 이미 지금 값을 말하면 붙이지 않는다. */
export const decisionFactsLine = (facts, question) => {
  const list = (Array.isArray(facts) ? facts : []).filter((f) => f?.text);
  if (!list.length) return "";
  if (list.some((f) => f.value && String(question || "").includes(f.value))) return "";
  return clean(`지금: ${list.map((f) => f.text).join(", ")}`, 200);
};

/** 답으로 쓰는 말. 도구가 아니다. */
const ANSWER_ONLY = new Set(["answer", "reply", "none", ""]);

/**
 * 되묻기의 답을 받아 부를 도구(nextTool)가 이번 턴 목록에 없으면 그 까닭 문장, 있으면 "".
 * 턴 목록을 모르는 실행(평가·시험 대역)에서는 보지 않는다.
 */
export const missingNextTool = (ctx, nextTool) => {
  const name = clean(nextTool, 40);
  const hasTool = ctx?.turnFacts?.hasTool;
  if (ANSWER_ONLY.has(name.toLowerCase()) || typeof hasTool !== "function" || hasTool(name)) return "";
  const opener = hasTool("open_work") ? " 그 일이 open_work에 적힌 업무 갈래의 일이면 먼저 갈래를 연 뒤 다시 물으세요." : "";
  return `「${name}」 도구가 이번 턴에 없어 답을 받아도 쓸 수 없습니다. 카드를 보이지 않았습니다.${opener} 아니면 날짜·대상 같은 값을 묻지 말고, 그 일은 Alter가 할 수 없다고 먼저 말한 뒤 search_product_guide로 찾은 화면을 안내하세요.`;
};

export default defineTool({
  name: "ask_user", mcp: "off",
  label: "질문하기",
  activity: "고를 보기를 준비하는 중",
  description:
    "꼭 필요한 정보·허락을 선택지 카드로 묻습니다.",
  input: z
    .object({
      question: z.string().min(1).max(200),
      options: z.array(option).min(1).max(6), // 하나뿐이면 handler가 묻지 않고 이어 하게 한다
      multiple: z.boolean().optional(),
      allowText: z.boolean().optional(),
      nextTool: z.string().optional().describe("답을 쓸 도구(글 답만이면 answer)"),
    })
    .strict(),
  permission: { roles: ["teacher", "student"], access: "self" },
  readOnly: true,
  promptHints: [
    "꼭 필요한 정보·허락이 빠지면 짐작하거나 거절하지 말고 ask_user로 한 번 묻습니다. 도구로 찾을 수 있는 건 먼저 찾습니다.",
  ],
  include: chatOnly,
  async handler(ctx, rawArgs = {}) {
    const filing = filingFirst(ctx);
    if (filing) return filing;
    const board = !ctx.decideForMe && boardAskFirst(ctx, rawArgs);
    if (board) return board;
    const given = givenAskFirst(ctx, rawArgs.question);
    if (given) return given;
    // 점검할 문장·내용을 요청 글에 적어 주었으면 수업·학생을 되묻지 않는다(#821). 답 단계의 고쳐 쓰기
    // (ensureGivenMaterialReview)는 글 답만 보므로, 카드로 되묻으면 그대로 빠져나갔다.
    if (givesMaterialToReview(ctx.userMessage ?? ctx.message ?? "")) {
      return { summary: GIVEN_MATERIAL_NO_ASK, error: GIVEN_MATERIAL_NO_ASK };
    }
    // 사용자가 "알아서 정해 줘"로 답한 턴은 다시 묻지 않는다(core/decideForMe.js).
    if (ctx.decideForMe) return { summary: DECIDE_FOR_ME_NO_ASK, error: DECIDE_FOR_ME_NO_ASK };
    // 답을 받아 부를 도구가 이번 턴에 없으면 묻지 않는다. 할 수 없는 일(백업 복원)의 날짜를 먼저 물어 되는 일처럼 보였다(#1197).
    const noTool = missingNextTool(ctx, rawArgs.nextTool);
    if (noTool) return { summary: noTool, error: noTool };
    // 한도를 넘으면 한 번은 줄여 다시 쓰게 돌려보낸다. 같은 턴에 또 넘치면(또는 턴 기억이 없는 실행이면) 낱말 사이에서 끊어 보인다 —
    // 물음 문장은 지킨다(fitQuestion). 계속 돌려보내면 카드가 영영 나가지 않고, 말없이 자르면 물음이 빠진다(#2754).
    const long = tooLongNote(rawArgs);
    if (long && ctx?.turnFacts && !ctx.turnFacts.askTooLong) {
      ctx.turnFacts.askTooLong = true;
      return { summary: long, error: long };
    }
    const question = fitQuestion(rawArgs.question);
    const options = (Array.isArray(rawArgs.options) ? rawArgs.options : [])
      .map((item) => ({
        label: clipWords(squash(item?.label), LIMITS.label),
        description: clipWords(squash(item?.description), LIMITS.description) || undefined,
        // 보기가 가리키는 대상(글·활동 id). 다음 턴 기록에 "고른 보기 → ref"로 남아 고른 대상을 다시 찾지 않는다(#772).
        ref: clean(item?.ref, 40) || undefined,
      }))
      .filter((item) => item.label)
      .slice(0, 6);
    // 보기 하나: 찾은 대상(ref)이 하나뿐이면 고를 것이 없으니 묻지 않고 이어 하게 한다(2026-12-16 기준선 3회차, 보드 하나).
    // ref 없는 보기 하나(「지침 작성하기」)는 고르기가 아니라 적어 받는 질문이라 적는 칸을 열어 묻는다. 막으면 모델이
    // allowText를 붙여 같은 질문을 다시 불렀다(newtools r13·r14 lib-create-bare 3.23 Alt, 두 단계).
    const only = options.length === 1 && options[0];
    if (only?.ref && rawArgs.allowText !== true) {
      const note = `고를 것이 「${only.label}」 하나뿐이라 묻지 않았습니다. 그것으로 이어서 하고, 답에서 무엇으로 했는지 밝히세요.`;
      return { summary: note, error: note };
    }
    const writeIn = Boolean(only);
    if (!question || options.length < (rawArgs.allowText === true || writeIn ? 1 : 2)) {
      return { summary: "질문과 선택지 두 개 이상이 필요합니다.", error: "질문과 선택지 두 개 이상이 필요합니다." };
    }
    // 이 턴에 읽은 지금 값(설정의 현재 상태)은 고르는 데 필요한 사실이다. 질문에 없으면 카드에 붙인다.
    const poolLine = candidatePoolLine(ctx.turnFacts?.candidatePool, options.length);
    const facts = [poolLine, decisionFactsLine(ctx.turnFacts?.decisionFacts, question)].filter(Boolean).join(" ");
    return {
      summary: "사용자에게 선택지 카드를 보였습니다. 답을 기다립니다.",
      display: "선택지를 보여 드림",
      ask: {
        id: crypto.randomBytes(8).toString("hex"),
        question,
        ...(facts ? { facts } : {}),
        // 사실 줄이 코드가 지은 후보 수 문장뿐이면 그 종류를 싣는다. 물음과 보기는 Alter가 지은 글이라 그대로다.
        ...(facts && saidOf(facts) ? { i18n: { facts: saidOf(facts) } } : {}),
        options,
        multiple: rawArgs.multiple === true,
        // 후보가 보기보다 많으면 직접 입력은 꼭 연다.
        allowText: rawArgs.allowText !== false || Boolean(poolLine) || writeIn,
        // 화면이 "알아서 정해 줘" 버튼을 함께 보인다. 이름이 여럿 맞아 사람을 고르는 카드에서는 뺀다(#796):
        // 누구를 넣을지 Alter가 아무나 고르면 안 된다.
        decideForMe: !ctx.turnFacts?.candidatePool,
      },
    };
  },
});
