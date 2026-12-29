/**
 * 이름이 여럿 맞았는데 모델이 되묻기 카드 없이 글로만 되묻고 끝낸 턴에 후보 카드를 붙인다(#796).
 * 그록 재검증(12/13): "「홍길동」에 해당하는 학생이 20명 있어 … 정확한 이름을 알려 주세요"만 오고
 * 고를 카드도, 직접 입력 칸도 없었다. 지침만으로는 모델이 카드를 빼먹으므로 도구가 남긴 후보 사실로 코드가 만든다.
 */
import { saidOf } from "../core/say.js";
import { kindOf, kindsOf } from "../core/sayLine.js";
import crypto from "crypto";
import { decidesForMe } from "../core/decideForMe.js";
import { candidatePoolLine } from "../tools/lib/candidates.js";

const clean = (value, max) => String(value || "").replace(/\s+/g, " ").trim().slice(0, max);

/** 후보 사실로 만든 되묻기 카드. 보기가 둘 미만이면 null. */
export const candidateAskOf = (pool) => {
  const options = (Array.isArray(pool?.options) ? pool.options : [])
    .map((item) => ({ label: clean(item?.label, 60), description: clean(item?.description, 120) || undefined, ref: clean(item?.ref, 40) || undefined })) // ref: 고른 보기의 대상 id가 다음 턴 기록에 남는다
    .filter((item) => item.label)
    .slice(0, 6);
  if (options.length < 2) return null;
  const query = clean(pool.query, 30);
  const total = Number(pool.total) || options.length;
  const count = pool.more ? `${total}명이 넘습니다` : `${total}명입니다`;
  const question = query ? `「${query}」에 맞는 사람이 ${count}. 누구인가요?` : `맞는 사람이 ${count}. 누구인가요?`;
  const facts = candidatePoolLine(pool, options.length);
  return {
    id: crypto.randomBytes(8).toString("hex"),
    question,
    ...(facts ? { facts } : {}),
    ...kindsOf({ question: kindOf(`read.ask.who${pool.more ? "More" : ""}${query ? "Of" : ""}`, { total, ...(query ? { query } : {}) }), facts: saidOf(facts) }),
    options,
    multiple: false,
    // 보기 밖 사람은 이름(번호)을 직접 적는다.
    allowText: true,
    // 누구를 넣을지는 사용자가 정한다. "알아서 정해 줘"로 아무나 고르지 않는다.
    decideForMe: false,
  };
};

export const CANDIDATE_CARD_STEP = {
  name: "candidate-card",
  needsModel: false,
  applies: (state, env) => {
    const { result } = state;
    if (env.mode !== "chat" || result.draft || result.ask || result.confirmation) return false;
    if (decidesForMe(env.input?.message)) return false;
    return Boolean(env.turnFacts?.candidatePool);
  },
  run: (state, env) => {
    const ask = candidateAskOf(env.turnFacts.candidatePool);
    if (ask) state.result.ask = ask;
    return state;
  },
};
