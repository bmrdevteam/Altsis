/**
 * 되묻기 카드. 일을 하는 데 꼭 필요한 정보나 허락이 없을 때, 짐작하거나 "할 수 없어요"로 끝내지 않고
 * 선택지 카드로 묻는다(피클 방식). 카드를 보이면 그 턴은 멈추고, 사용자가 고른 답이 다음 메시지로 온다.
 * 저장하지 않는다.
 */

import crypto from "crypto";
import { z } from "zod";
import { GIVEN_MATERIAL_NO_ASK, givesMaterialToReview } from "../../core/adviceContract.js";
import { DECIDE_FOR_ME_NO_ASK } from "../../core/decideForMe.js";
import { defineTool } from "../defineTool.js";
import { chatOnly } from "../lib/chatOnly.js";
import { filingFirst } from "../lib/filingGuard.js";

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
 * 이 턴 도구가 남긴 후보 수(candidatePool)가 보기보다 많으면 보기 위에 붙일 줄. 아니면 "".
 * 보기 버튼 6개만 보여 몇 명 중 몇 명인지 알 수 없었다(#796 재검증: 홍길동 17명에 버튼 6개).
 */
export const candidatePoolLine = (pool, optionCount) => {
  const total = Number(pool?.total) || 0;
  if (!pool || (total <= optionCount && !pool.more)) return "";
  const who = pool.query ? `「${clean(pool.query, 30)}」 후보` : "후보";
  const count = pool.more ? `${total}명이 넘어` : `${total}명이라`;
  return `${who}가 ${count} ${optionCount}명만 보기로 보입니다. 다른 사람은 이름과 번호를 직접 입력해 주세요.`; // 조사 고정: 「후보」 뒤
};

/** 질문이 이미 지금 값을 말하면 붙이지 않는다. */
export const decisionFactsLine = (facts, question) => {
  const list = (Array.isArray(facts) ? facts : []).filter((f) => f?.text);
  if (!list.length) return "";
  if (list.some((f) => f.value && String(question || "").includes(f.value))) return "";
  return clean(`지금: ${list.map((f) => f.text).join(", ")}`, 200);
};

export default defineTool({
  name: "ask_user",
  label: "질문하기",
  activity: "고를 보기를 준비하는 중",
  description:
    "꼭 필요한 정보나 허락이 없을 때 선택지 카드로 묻고 답을 기다립니다.",
  input: z
    .object({
      question: z.string().min(1).max(200),
      options: z.array(option).min(2).max(6),
      multiple: z.boolean().optional(),
      allowText: z.boolean().optional(),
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
    // 점검할 문장·내용을 요청 글에 적어 주었으면 수업·학생을 되묻지 않는다(#821). 답 단계의 고쳐 쓰기
    // (ensureGivenMaterialReview)는 글 답만 보므로, 카드로 되묻으면 그대로 빠져나갔다.
    if (givesMaterialToReview(ctx.userMessage ?? ctx.message ?? "")) {
      return { summary: GIVEN_MATERIAL_NO_ASK, error: GIVEN_MATERIAL_NO_ASK };
    }
    // 사용자가 "알아서 정해 줘"로 답한 턴은 다시 묻지 않는다(core/decideForMe.js).
    if (ctx.decideForMe) return { summary: DECIDE_FOR_ME_NO_ASK, error: DECIDE_FOR_ME_NO_ASK };
    const question = clean(rawArgs.question, 200);
    const options = (Array.isArray(rawArgs.options) ? rawArgs.options : [])
      .map((item) => ({
        label: clean(item?.label, 60),
        description: clean(item?.description, 120) || undefined,
        // 보기가 가리키는 대상(글·활동 id). 다음 턴 기록에 "고른 보기 → ref"로 남아 고른 대상을 다시 찾지 않는다(#772).
        ref: clean(item?.ref, 40) || undefined,
      }))
      .filter((item) => item.label)
      .slice(0, 6);
    if (!question || options.length < 2) {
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
        options,
        multiple: rawArgs.multiple === true,
        // 후보가 보기보다 많으면 직접 입력은 꼭 연다.
        allowText: rawArgs.allowText !== false || Boolean(poolLine),
        // 화면이 "알아서 정해 줘" 버튼을 함께 보인다.
        decideForMe: true,
      },
    };
  },
});
