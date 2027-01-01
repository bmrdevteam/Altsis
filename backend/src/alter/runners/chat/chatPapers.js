/**
 * 챗봇이 받은 문서 부탁(2026-12-31 #2847 130묶음). 챗봇에 「중2 이차방정식 쪽지시험 5문항」이라고 하면 채팅 글로만 답하고,
 * 「인수인계서 초안 써 줘」에는 빈 제목만 늘어놓았다. 문서 스킬은 에이전트 길에만 있었다.
 * 이름을 말한 새 문서와 이 대화에서 만든 문서를 고치는 말은 챗봇에서도 문서 스킬이 쓴다. 맡지 않으면 예전처럼 챗봇이 받는다.
 */
import { paperKindOf } from "../../core/docSkeletons.js";
import { spokenMinutes } from "../../core/docLength.js";
import { addUsage } from "../../core/usage.js";
import { ANY_DOC, delegableKind, delegatesDoc, editableDoc, FILED, workOnPriorDoc, writeDelegated } from "./docDelegate.js";
import { letterAnswer } from "./letterAnswer.js";
import { runBest, triesTwice } from "./pickBest.js";
import { deepComplete } from "./planTurn.js";

/** 「가정통신문 첫 인사말 한 문단 써 줘」는 문서가 아니라 채팅에 바로 받을 글이다. */
const PIECE = "문단";
/** 결재받는 글은 낼 양식부터 찾아야 해서 넘김을 묻는다. 종류를 말하지 않은 글과 붙여 준 글을 다루는 말은 챗봇도 잘 답한다. */
const namesPaper = (prepared) => {
  const kind = delegableKind(prepared);
  // 「3분짜리 사회 대본」은 읽을 말을 코드가 세어야 시간이 맞는다. 챗봇은 2분이 안 되는 글을 「약 3분」이라고 했다(#2847 171묶음).
  if (kind === ANY_DOC && spokenMinutes(prepared.input.message)) return true;
  return Boolean(kind) && kind === paperKindOf(prepared.input.message) && !FILED.includes(kind) && !prepared.input.message.includes(PIECE);
};

/** 모델 없이 가른다. routes/alterTurnSkill.js quickFirst가 문서 스킬까지 돌려 볼 말인지 볼 때도 쓴다. */
export const paperAsked = ({ message = "", history = [], pageContext = null } = {}) => {
  const turn = { input: { message, history }, ctx: { pageContext } };
  return Boolean(editableDoc(turn)) || namesPaper(turn);
};

/** 학교 템플릿에 맞추거나 학교 자료를 찾아 읽어야 하는 문서. 챗봇이 쓰면 빈 글이 되니 「에이전트로」를 묻는다. */
const NEEDS_AGENT = ["doc:template", "doc:judge-lookup"];
/** @returns {Promise<{ made: object|null, usage: object|null, toAgent?: boolean }>} made가 없으면 챗봇이 받는다(toAgent면 에이전트로 넘긴다). usage는 그때까지 쓴 양 */
export const writePaper = async ({ prepared, skillGate, complete }) => {
  const doc = editableDoc(prepared);
  const judged = doc || !namesPaper(prepared) ? null : await delegatesDoc({ prepared, complete });
  if (judged?.activity || !(doc || judged?.yes)) return { made: null, usage: judged?.usage || null, toAgent: Boolean(judged?.activity) || NEEDS_AGENT.includes(judged?.miss), miss: judged?.miss || (judged?.activity ? "doc:with-activity" : "") }; // 활동도 함께면 확인 카드까지 내는 에이전트의 일이다
  let spent = judged?.usage || null;
  const run = async () => {
    const out = await (doc ? workOnPriorDoc({ prepared, doc, complete: deepComplete(complete), skillGate }) : writeDelegated({ prepared, skillGate, complete: deepComplete(complete), parts: judged.parts }));
    if (out?.draft || out?.told) return { ...letterAnswer(out, prepared.input.message), toolNames: ["use_skill"], tokenUsage: out.usage };
    spent = addUsage(spent, out?.usage);
    throw new Error("document skill made no draft");
  };
  const { message, history } = prepared.input;
  const made = await (triesTwice(prepared) ? runBest({ run, message, history, complete }) : run()).catch(() => null);
  return { made, usage: spent, toAgent: false };
};
